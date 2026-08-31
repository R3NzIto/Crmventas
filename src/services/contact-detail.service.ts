import { prisma } from "@/lib/prisma";

export type ContactTimelineKind = "message" | "note" | "deal" | "form" | "lead";

export interface ContactTimelineEntry {
  id: string;
  kind: ContactTimelineKind;
  at: Date;
  title: string;
  detail: string | null;
  meta: string | null;
}

export interface ContactDetail {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  tags: string[];
  source: string | null;
  createdAt: Date;
  openDealsValue: number;
  dealCount: number;
  timeline: ContactTimelineEntry[];
}

function trim(value: string, max = 160): string {
  return value.length > max ? `${value.slice(0, max)}…` : value;
}

/**
 * Ficha 360 de un contacto: todo lo que paso con el, en una sola linea de tiempo.
 * Cada consulta filtra por agencyId; el contacto se busca por id + agencyId, asi
 * que un id de otro tenant devuelve null en vez de filtrar datos.
 */
export async function getContactDetail(contactId: string, agencyId: string): Promise<ContactDetail | null> {
  const contact = await prisma.contact.findFirst({
    where: { id: contactId, agencyId },
    include: {
      notes: { include: { author: { select: { email: true } } }, orderBy: { createdAt: "desc" }, take: 50 },
      deals: { include: { stage: { select: { name: true } } } },
      formSubmissions: { include: { form: { select: { name: true } } }, orderBy: { submittedAt: "desc" }, take: 20 },
      leadQualifications: { orderBy: { createdAt: "desc" }, take: 20 },
      conversations: {
        include: { messages: { orderBy: { sentAt: "desc" }, take: 20 } }
      }
    }
  });

  if (!contact) {
    return null;
  }

  const timeline: ContactTimelineEntry[] = [];

  for (const conversation of contact.conversations) {
    for (const message of conversation.messages) {
      timeline.push({
        id: `message-${message.id}`,
        kind: "message",
        at: message.sentAt ?? contact.createdAt,
        title: message.direction === "inbound" ? "Mensaje recibido" : "Mensaje enviado",
        detail: trim(message.content),
        meta: conversation.channel
      });
    }
  }

  for (const note of contact.notes) {
    timeline.push({
      id: `note-${note.id}`,
      kind: "note",
      at: note.createdAt,
      title: "Nota",
      detail: trim(note.body, 400),
      meta: note.author?.email ?? null
    });
  }

  for (const deal of contact.deals) {
    timeline.push({
      id: `deal-${deal.id}`,
      kind: "deal",
      at: contact.createdAt,
      title: deal.title,
      detail: `${deal.stage.name} · $${deal.value.toLocaleString("es-AR")}`,
      meta: deal.status
    });
  }

  for (const submission of contact.formSubmissions) {
    timeline.push({
      id: `form-${submission.id}`,
      kind: "form",
      at: submission.submittedAt,
      title: `Envió el formulario "${submission.form.name}"`,
      detail: null,
      meta: null
    });
  }

  for (const lead of contact.leadQualifications) {
    timeline.push({
      id: `lead-${lead.id}`,
      kind: "lead",
      at: lead.createdAt,
      title: `Calificación IA · score ${lead.leadScore}`,
      detail: lead.recommendedAction,
      meta: lead.intent
    });
  }

  timeline.sort((a, b) => b.at.getTime() - a.at.getTime());

  const openDeals = contact.deals.filter((deal) => deal.status === "open");

  return {
    id: contact.id,
    firstName: contact.firstName,
    lastName: contact.lastName,
    email: contact.email,
    phone: contact.phone,
    tags: contact.tags,
    source: contact.source,
    createdAt: contact.createdAt,
    openDealsValue: openDeals.reduce((total, deal) => total + deal.value, 0),
    dealCount: contact.deals.length,
    timeline
  };
}
