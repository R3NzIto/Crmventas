import { Mail, MessageCircle, MessageSquare } from "lucide-react";
import { getServerSession } from "next-auth";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import { DashboardTasks } from "@/app/(dashboard)/dashboard/dashboard-tasks";
import { authOptions } from "@/lib/auth";
import { avatarGradient, initials } from "@/lib/avatar";
import { getDashboardMetrics, type DashboardQueueItem } from "@/services/dashboard-metrics.service";

const CHANNEL_ICON: Record<string, LucideIcon> = {
  email: Mail,
  sms: MessageSquare,
  whatsapp: MessageCircle
};

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("es-AR", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(value);
}

function formatDayLabel(): string {
  return new Intl.DateTimeFormat("es-AR", { weekday: "long", day: "numeric", month: "long" }).format(new Date());
}

/**
 * Resalta la primera aparicion del nombre del contacto dentro de la oracion.
 * No siempre lo encuentra: recommendedAction lo escribe la IA en texto libre y
 * no esta garantizado que mencione el nombre. Sin match, la oracion se muestra
 * igual, solo sin el resaltador — degrada con gracia en vez de romper.
 */
function Sentence({ text, highlight, className }: { text: string; highlight: string; className: string }) {
  const index = highlight ? text.indexOf(highlight) : -1;
  if (index === -1) {
    return <p className={className}>{text}</p>;
  }
  const before = text.slice(0, index);
  const match = text.slice(index, index + highlight.length);
  const after = text.slice(index + highlight.length);
  return (
    <p className={className}>
      {before}
      <span className="marca">{match}</span>
      {after}
    </p>
  );
}

/** Cada item de la cola marca su propia jerarquia: los primeros dos se destacan,
 * el resto queda mas chico y sin resaltador — mismo patron que valido el mockup
 * al probarlo con volumen alto. */
function queueItemStyle(index: number): { size: string; barColor: string; showAvatar: boolean; showHighlight: boolean } {
  if (index === 0) {
    return { size: "text-[27px] leading-[1.32] font-medium", barColor: "bg-on-surface", showAvatar: true, showHighlight: true };
  }
  if (index === 1) {
    return { size: "text-[21px] leading-[1.36]", barColor: "bg-on-surface-variant", showAvatar: true, showHighlight: true };
  }
  if (index === 2) {
    return { size: "text-[17px] leading-[1.4]", barColor: "bg-outline", showAvatar: false, showHighlight: false };
  }
  return { size: "text-[15px] leading-[1.45] text-secondary", barColor: "bg-outline-variant", showAvatar: false, showHighlight: false };
}

function QueueRow({ item, index }: { item: DashboardQueueItem; index: number }) {
  const style = queueItemStyle(index);
  const Icon = CHANNEL_ICON[item.channel];
  const firstName = item.contactName.split(" ")[0] ?? item.contactName;

  return (
    <div className="flex gap-4 border-b border-outline-variant py-5 last:border-b-0">
      <div className={`w-[3px] shrink-0 rounded-full ${style.barColor}`} />
      {style.showAvatar ? (
        <span
          className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold text-white shadow-[inset_0_-3px_6px_rgba(0,0,0,0.14),inset_0_1px_1px_rgba(255,255,255,0.2)]"
          style={{ background: avatarGradient(item.contactId) }}
        >
          {initials(item.contactName)}
        </span>
      ) : null}
      <div className="min-w-0 flex-1">
        <Sentence text={item.sentence} highlight={style.showHighlight ? firstName : ""} className={`voz ${style.size} text-on-surface`} />
        <div className="mt-2 flex flex-wrap items-center gap-2 text-body-sm text-secondary">
          <span>{item.detail}</span>
          {Icon ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="text-outline">·</span>
              <Icon className="h-3 w-3" strokeWidth={1.8} />
            </span>
          ) : null}
        </div>
      </div>
      {index === 0 ? (
        <Link
          href="/dashboard/inbox"
          className="flex shrink-0 items-center self-center rounded-full border border-on-surface px-4 py-1.5 text-label-md font-medium text-on-surface"
        >
          Responder
        </Link>
      ) : null}
    </div>
  );
}

export default async function DashboardRoute() {
  const session = await getServerSession(authOptions);
  const agencyId = session?.user.agencyId;
  if (!agencyId) {
    redirect("/login");
  }

  const metrics = await getDashboardMetrics(agencyId);
  const remaining = metrics.summary.openConversationCount - metrics.queue.length;

  return (
    <section className="mx-auto flex w-full max-w-[1400px] gap-0 px-container-padding py-stack-lg">
      <div className="w-full max-w-[42rem] shrink-0">
        <div className="flex items-baseline gap-3 pb-1">
          <h1 data-testid="dashboard-title" className="text-label-md font-semibold capitalize text-on-surface">
            {formatDayLabel()}
          </h1>
          <span className="text-body-sm text-secondary">
            {metrics.queue.length === 0 ? "todo al día" : `${metrics.queue.length} ${metrics.queue.length === 1 ? "cosa" : "cosas"} para hoy`}
          </span>
        </div>

        <div data-testid="dashboard-queue" className="flex flex-col">
          {metrics.queue.length === 0 ? (
            <p className="voz py-8 text-[17px] text-secondary">No hay conversaciones abiertas que necesiten atención.</p>
          ) : (
            metrics.queue.map((item, index) => <QueueRow key={item.id} item={item} index={index} />)
          )}
        </div>

        {remaining > 0 ? (
          <div className="flex items-center gap-2.5 pt-4">
            <span className="text-body-sm text-secondary">Todo lo demás está al día.</span>
            <Link href="/dashboard/inbox" className="text-body-sm text-on-surface underline decoration-outline-variant underline-offset-4">
              Ver las {remaining} conversaciones restantes
            </Link>
          </div>
        ) : null}
      </div>

      {/* Gutter flexible: absorbe el ancho sobrante entre la cola y el riel,
          asi el riel queda anclado cerca del borde derecho de la pagina. */}
      <div className="grow" />

      <aside className="flex w-[280px] shrink-0 flex-col gap-7 pt-1">
        <div>
          <span className="text-label-sm uppercase tracking-wide text-secondary">Tu día</span>
          <div className="mt-3 flex flex-col gap-2">
            <div className="flex items-baseline justify-between">
              <span className="text-body-sm text-secondary">Pipeline abierto</span>
              <span className="voz text-[16px] text-on-surface" data-numeric>
                {formatCurrency(metrics.summary.pipelineValue)}
              </span>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-body-sm text-secondary">Oportunidades</span>
              <span className="voz text-[16px] text-on-surface" data-numeric>
                {metrics.summary.openDealCount}
              </span>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-body-sm text-secondary">Cierre promedio</span>
              <span className="voz text-[16px] text-on-surface" data-numeric>
                {metrics.summary.avgCloseDays !== null ? `${metrics.summary.avgCloseDays} días` : "—"}
              </span>
            </div>
          </div>
          <Link href="/dashboard/pipelines" className="mt-3 inline-block text-body-sm text-secondary underline decoration-outline-variant underline-offset-4">
            Ver pipeline
          </Link>
        </div>

        <div className="border-t border-outline-variant pt-6">
          <span className="text-label-sm uppercase tracking-wide text-secondary">Tareas</span>
          <div className="mt-3">
            <DashboardTasks tasks={metrics.tasks.map((task) => ({ ...task, dueAt: task.dueAt ? task.dueAt.toISOString() : null }))} />
          </div>
        </div>

        <div className="mt-auto border-t border-outline-variant pt-6">
          <span className="text-label-sm uppercase tracking-wide text-secondary">Accesos</span>
          <div className="mt-3 flex flex-col gap-2.5">
            <Link href="/dashboard/contacts" className="text-body-sm text-on-surface">
              Contactos
            </Link>
            <Link href="/dashboard/pipelines" className="text-body-sm text-on-surface">
              Pipeline
            </Link>
            <Link href="/dashboard/workflows" className="text-body-sm text-on-surface">
              Automatizaciones
            </Link>
          </div>
        </div>
      </aside>
    </section>
  );
}
