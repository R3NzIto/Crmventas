"use client";

import {
  ArrowLeft,
  CircleDollarSign,
  FileText,
  Mail,
  MessageCircle,
  Phone,
  Plus,
  Sparkles,
  StickyNote,
  type LucideIcon
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SkeletonList } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { ContactDetail as ContactDetailData, ContactTimelineKind } from "@/services/contact-detail.service";

interface TaskRow {
  id: string;
  title: string;
  description: string | null;
  dueAt: string | null;
  status: "pending" | "done";
  assignedTo: { id: string; email: string } | null;
}

const TIMELINE_ICONS: Record<ContactTimelineKind, LucideIcon> = {
  message: MessageCircle,
  note: StickyNote,
  deal: CircleDollarSign,
  form: FileText,
  lead: Sparkles
};

function formatDateTime(value: string | Date): string {
  return new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("es-AR", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(value));
}

function currency(value: number): string {
  return new Intl.NumberFormat("es-AR", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(value);
}

function contactName(contact: ContactDetailData): string {
  return `${contact.firstName} ${contact.lastName}`.trim() || contact.email || contact.phone || "Contacto";
}

export function ContactDetail({ contact }: { contact: ContactDetailData }) {
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [tasksLoading, setTasksLoading] = useState(true);
  const [noteBody, setNoteBody] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [savingTask, setSavingTask] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadTasks = useCallback(async (): Promise<void> => {
    setTasksLoading(true);
    try {
      const response = await fetch(`/api/contacts/${contact.id}/tasks`);
      if (!response.ok) {
        throw new Error("No se pudieron cargar las tareas");
      }
      const payload = (await response.json()) as { data: TaskRow[] };
      setTasks(payload.data);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "No se pudieron cargar las tareas");
    } finally {
      setTasksLoading(false);
    }
  }, [contact.id]);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  async function saveNote(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!noteBody.trim()) {
      return;
    }
    setSavingNote(true);
    setError(null);
    const response = await fetch(`/api/contacts/${contact.id}/notes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: noteBody })
    });
    setSavingNote(false);
    if (!response.ok) {
      setError("No se pudo guardar la nota");
      return;
    }
    setNoteBody("");
    // El timeline lo arma el server component: recargar es lo que lo refresca.
    window.location.reload();
  }

  async function createTask(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    // Se guarda la referencia antes del await: React deja currentTarget en null
    // al terminar el handler, y usarlo despues rompe el reset y corta la recarga.
    const form = event.currentTarget;
    const formData = new FormData(form);
    const title = String(formData.get("taskTitle") ?? "").trim();
    if (!title) {
      return;
    }
    const dueDate = String(formData.get("taskDueAt") ?? "");
    setSavingTask(true);
    setError(null);
    const response = await fetch(`/api/contacts/${contact.id}/tasks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        dueAt: dueDate ? new Date(`${dueDate}T12:00:00`).toISOString() : undefined
      })
    });
    setSavingTask(false);
    if (!response.ok) {
      setError("No se pudo crear la tarea");
      return;
    }
    form.reset();
    await loadTasks();
  }

  async function toggleTask(task: TaskRow): Promise<void> {
    const next = task.status === "done" ? "pending" : "done";
    // Optimista: marcar una tarea tiene que sentirse inmediato.
    setTasks((current) => current.map((item) => (item.id === task.id ? { ...item, status: next } : item)));
    const response = await fetch(`/api/tasks/${task.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: next })
    });
    if (!response.ok) {
      setError("No se pudo actualizar la tarea");
      await loadTasks();
    }
  }

  const pendingTasks = tasks.filter((task) => task.status === "pending").length;

  return (
    <section className="mx-auto flex w-full max-w-[1600px] flex-col gap-stack-lg p-container-padding">
      <div>
        <Link
          href="/dashboard/contacts"
          className="inline-flex items-center gap-1.5 text-label-md font-medium text-secondary transition-colors hover:text-on-surface"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
          Contactos
        </Link>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-4">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-primary-fixed text-[1.1rem] font-semibold text-primary-fixed-foreground">
            {contactName(contact).slice(0, 2).toUpperCase()}
          </span>
          <div>
            <h1 data-testid="contact-detail-name" className="text-display-lg text-on-background">
              {contactName(contact)}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-body-sm text-secondary">
              {contact.email ? (
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5" strokeWidth={1.75} />
                  {contact.email}
                </span>
              ) : null}
              {contact.phone ? (
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5" strokeWidth={1.75} />
                  {contact.phone}
                </span>
              ) : null}
              <span>Alta {formatDateTime(contact.createdAt)}</span>
            </div>
            {contact.tags.length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {contact.tags.map((tag) => (
                  <span key={tag} className="rounded-full bg-surface-container px-2.5 py-0.5 text-label-sm text-secondary">
                    {tag}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          {[
            { label: "Pipeline", value: currency(contact.openDealsValue) },
            { label: "Oportunidades", value: String(contact.dealCount) },
            { label: "Pendientes", value: String(pendingTasks) }
          ].map((stat) => (
            <div key={stat.label} className="rounded-xl border border-outline-variant bg-surface-container-lowest px-4 py-3">
              <p className="text-label-sm text-secondary">{stat.label}</p>
              <p className="mt-1 text-headline-sm text-on-surface">{stat.value}</p>
            </div>
          ))}
        </div>
      </div>

      {error ? (
        <p role="alert" className="rounded-lg bg-destructive-container px-3 py-2.5 text-body-sm text-destructive-container-foreground">
          {error}
        </p>
      ) : null}

      <div className="grid gap-stack-lg xl:grid-cols-[1.35fr_0.65fr]">
        <section className="rounded-xl border border-outline-variant bg-surface-container-lowest shadow-sm">
          <div className="border-b border-outline-variant px-5 py-4">
            <h2 className="text-headline-sm text-on-surface">Actividad</h2>
            <p className="text-body-sm text-secondary">Mensajes, notas, oportunidades y formularios en una sola línea.</p>
          </div>

          <form onSubmit={(event) => void saveNote(event)} className="border-b border-outline-variant p-5">
            <Label htmlFor="noteBody">Agregar nota</Label>
            <textarea
              id="noteBody"
              value={noteBody}
              onChange={(event) => setNoteBody(event.target.value)}
              rows={3}
              placeholder="Qué se habló, qué quedó pendiente..."
              className="mt-2 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3.5 py-2.5 text-body-md text-on-surface outline-none transition-colors placeholder:text-secondary focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
            <div className="mt-3 flex justify-end">
              <Button type="submit" disabled={savingNote || !noteBody.trim()}>
                {savingNote ? "Guardando..." : "Guardar nota"}
              </Button>
            </div>
          </form>

          <div data-testid="contact-timeline" className="divide-y divide-outline-variant">
            {contact.timeline.length === 0 ? (
              <EmptyState
                icon={MessageCircle}
                title="Sin actividad todavía"
                description="Cuando entre un mensaje, se cargue una nota o se cree una oportunidad, va a aparecer acá."
              />
            ) : (
              contact.timeline.map((entry) => {
                const Icon = TIMELINE_ICONS[entry.kind];
                return (
                  <article key={entry.id} className="flex gap-3 px-5 py-4">
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-container text-secondary">
                      <Icon className="h-4 w-4" strokeWidth={1.75} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="text-body-sm font-semibold text-on-surface">{entry.title}</p>
                        <time className="text-label-sm text-secondary">{formatDateTime(entry.at)}</time>
                      </div>
                      {entry.detail ? <p className="mt-1 text-body-sm leading-relaxed text-secondary">{entry.detail}</p> : null}
                      {entry.meta ? (
                        <span className="mt-2 inline-flex rounded bg-surface-container px-2 py-0.5 text-label-sm text-secondary">
                          {entry.meta}
                        </span>
                      ) : null}
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </section>

        <section className="h-fit rounded-xl border border-outline-variant bg-surface-container-lowest shadow-sm">
          <div className="border-b border-outline-variant px-5 py-4">
            <h2 className="text-headline-sm text-on-surface">Próximos pasos</h2>
            <p className="text-body-sm text-secondary">Lo que hay que hacer con este contacto.</p>
          </div>

          <form onSubmit={(event) => void createTask(event)} className="space-y-3 border-b border-outline-variant p-5">
            <div className="space-y-2">
              <Label htmlFor="taskTitle">Tarea</Label>
              <Input id="taskTitle" name="taskTitle" placeholder="Llamar para cerrar la propuesta" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="taskDueAt">Vence</Label>
              <Input id="taskDueAt" name="taskDueAt" type="date" />
            </div>
            <Button type="submit" variant="outline" className="w-full" disabled={savingTask}>
              <Plus className="h-4 w-4" />
              {savingTask ? "Creando..." : "Agregar tarea"}
            </Button>
          </form>

          <div data-testid="contact-tasks" className="divide-y divide-outline-variant">
            {tasksLoading ? (
              <SkeletonList items={2} />
            ) : tasks.length === 0 ? (
              <EmptyState icon={Plus} title="Sin tareas" description="Agregá el próximo paso para no perder el seguimiento." compact />
            ) : (
              tasks.map((task) => (
                <label key={task.id} className="flex cursor-pointer items-start gap-3 px-5 py-3 transition-colors hover:bg-surface-container-low">
                  <input
                    type="checkbox"
                    checked={task.status === "done"}
                    onChange={() => void toggleTask(task)}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-outline-variant accent-[hsl(var(--primary))]"
                  />
                  <span className="min-w-0 flex-1">
                    <span
                      className={cn(
                        "block text-body-sm",
                        task.status === "done" ? "text-secondary line-through" : "font-medium text-on-surface"
                      )}
                    >
                      {task.title}
                    </span>
                    {task.dueAt ? <span className="mt-0.5 block text-label-sm text-secondary">Vence {formatDate(task.dueAt)}</span> : null}
                  </span>
                </label>
              ))
            )}
          </div>
        </section>
      </div>
    </section>
  );
}
