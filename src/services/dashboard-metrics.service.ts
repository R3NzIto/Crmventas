import { prisma } from "@/lib/prisma";

export interface DashboardQueueItem {
  id: string;
  contactId: string;
  contactName: string;
  channel: string;
  /** null = todavia sin calificar por la IA. */
  score: number | null;
  /** La oracion completa que se muestra: viene de la IA (recommendedAction) o de una plantilla. */
  sentence: string;
  detail: string;
  openDealValue: number | null;
  lastMessageAt: Date | null;
}

export interface DashboardDaySummary {
  pipelineValue: number;
  openDealCount: number;
  /** null cuando no hay deals ganados con fecha de cierre para promediar. */
  avgCloseDays: number | null;
  openConversationCount: number;
}

export interface DashboardTask {
  id: string;
  title: string;
  dueAt: Date | null;
}

export interface DashboardMetrics {
  queue: DashboardQueueItem[];
  summary: DashboardDaySummary;
  tasks: DashboardTask[];
}

/** Cuantos items entran en la cola visible antes de mandar al usuario a la lista completa. */
const QUEUE_VISIBLE_LIMIT = 4;
/** Pool de candidatos sobre el que se ordena por score en JS antes de recortar. */
const QUEUE_CANDIDATE_POOL = 24;
const TASKS_LIMIT = 2;

function contactName(contact: { firstName: string; lastName: string; email: string | null; phone: string | null }): string {
  return `${contact.firstName} ${contact.lastName}`.trim() || contact.email || contact.phone || "Contacto sin nombre";
}

function currency(value: number): string {
  return new Intl.NumberFormat("es-AR", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(value);
}

const CHANNEL_LABEL: Record<string, string> = { email: "Email", sms: "SMS", whatsapp: "WhatsApp" };

function relativeTime(value: Date | null): string {
  if (!value) {
    return "Sin actividad";
  }
  const diffMs = Date.now() - value.getTime();
  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  if (hours < 1) {
    return "hace instantes";
  }
  if (hours < 24) {
    return `hace ${hours} ${hours === 1 ? "hora" : "horas"}`;
  }
  const days = Math.floor(hours / 24);
  return `hace ${days} ${days === 1 ? "día" : "días"}`;
}

/**
 * La oracion de la cola. Si hay calificacion de IA, es recommendedAction tal
 * cual — se espera que ya venga imperativa (ver el prompt en lead-ai.service).
 * Sin calificacion, cae a una plantilla fija: sigue siendo una oracion, no un
 * dato crudo, aunque no tenga la voz de la IA.
 */
function buildSentence(name: string, recommendedAction: string | null, hasUnread: boolean): string {
  if (recommendedAction) {
    return recommendedAction;
  }
  return hasUnread ? `Revisá el mensaje de ${name}.` : `Seguí la conversación con ${name}.`;
}

export async function getDashboardMetrics(agencyId: string): Promise<DashboardMetrics> {
  const [openDeals, wonDealsWithDates, openConversationCount, candidateConversations, pendingTasks] = await Promise.all([
    prisma.deal.findMany({
      where: { status: "open", contact: { agencyId } },
      select: { value: true }
    }),
    // createdAt es reciente para deals viejos (se agrego con la migracion), asi que
    // el promedio puede quedar corto hasta que haya suficientes cierres nuevos.
    prisma.deal.findMany({
      where: { status: "won", closeDate: { not: null }, contact: { agencyId } },
      select: { createdAt: true, closeDate: true }
    }),
    prisma.conversation.count({ where: { agencyId, status: { not: "CLOSED" } } }),
    prisma.conversation.findMany({
      where: { agencyId, status: { not: "CLOSED" } },
      orderBy: { lastMessageAt: "desc" },
      take: QUEUE_CANDIDATE_POOL,
      select: {
        id: true,
        channel: true,
        unreadCount: true,
        lastMessageAt: true,
        contact: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            phone: true,
            deals: { where: { status: "open" }, select: { value: true } }
          }
        },
        leadQualifications: {
          where: { isLead: true },
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { leadScore: true, recommendedAction: true }
        }
      }
    }),
    prisma.task.findMany({
      where: { agencyId, status: "pending" },
      orderBy: [{ dueAt: "asc" }, { createdAt: "asc" }],
      take: TASKS_LIMIT,
      select: { id: true, title: true, dueAt: true }
    })
  ]);

  const openDealCount = openDeals.length;
  const pipelineValue = openDeals.reduce((total, deal) => total + deal.value, 0);

  const closeDurations = wonDealsWithDates
    .filter((deal): deal is typeof deal & { closeDate: Date } => deal.closeDate !== null)
    .map((deal) => (deal.closeDate.getTime() - deal.createdAt.getTime()) / (1000 * 60 * 60 * 24));
  const avgCloseDays = closeDurations.length > 0 ? Math.round(closeDurations.reduce((a, b) => a + b, 0) / closeDurations.length) : null;

  const queueItems: DashboardQueueItem[] = candidateConversations.map((conversation) => {
    const qualification = conversation.leadQualifications[0];
    const openDealValue = conversation.contact.deals.reduce((total, deal) => total + deal.value, 0);
    const name = contactName(conversation.contact);
    const hasUnread = conversation.unreadCount > 0;

    const detailParts = [
      hasUnread ? `${conversation.unreadCount} sin leer` : relativeTime(conversation.lastMessageAt),
      CHANNEL_LABEL[conversation.channel] ?? conversation.channel,
      openDealValue > 0 ? `${currency(openDealValue)} abiertos` : null
    ].filter((part): part is string => Boolean(part));

    return {
      id: conversation.id,
      contactId: conversation.contact.id,
      contactName: name,
      channel: conversation.channel,
      score: qualification?.leadScore ?? null,
      sentence: buildSentence(name, qualification?.recommendedAction ?? null, hasUnread),
      detail: detailParts.join(" · "),
      openDealValue: openDealValue > 0 ? openDealValue : null,
      lastMessageAt: conversation.lastMessageAt
    };
  });

  // Score mas alto primero; sin calificar va al final. Dentro de un mismo score,
  // se respeta el orden de llegada (ya viene por lastMessageAt desc de la query).
  queueItems.sort((a, b) => (b.score ?? -1) - (a.score ?? -1));

  return {
    queue: queueItems.slice(0, QUEUE_VISIBLE_LIMIT),
    summary: {
      pipelineValue,
      openDealCount,
      avgCloseDays,
      openConversationCount
    },
    tasks: pendingTasks
  };
}
