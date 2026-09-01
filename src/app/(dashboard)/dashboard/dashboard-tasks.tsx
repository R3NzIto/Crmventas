"use client";

import { useState } from "react";
import type { DashboardTask } from "@/services/dashboard-metrics.service";

function formatDue(value: string | null): string | null {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  const today = new Date();
  const isToday = date.toDateString() === today.toDateString();
  if (isToday) {
    return "Vence hoy";
  }
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (date.toDateString() === tomorrow.toDateString()) {
    return "Vence mañana";
  }
  return `Vence ${new Intl.DateTimeFormat("es-AR", { day: "2-digit", month: "short" }).format(date)}`;
}

interface DashboardTaskItem extends Omit<DashboardTask, "dueAt"> {
  dueAt: string | null;
}

export function DashboardTasks({ tasks }: { tasks: DashboardTaskItem[] }) {
  const [items, setItems] = useState(tasks);

  async function markDone(taskId: string): Promise<void> {
    // Optimista: marcar una tarea tiene que sentirse inmediato. Se saca de la
    // lista visible directo, sin esperar la respuesta.
    setItems((current) => current.filter((task) => task.id !== taskId));
    const response = await fetch(`/api/tasks/${taskId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "done" })
    });
    if (!response.ok) {
      setItems(tasks);
    }
  }

  if (items.length === 0) {
    return <p className="text-body-sm text-secondary">Sin tareas pendientes.</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      {items.map((task) => (
        <label key={task.id} className="flex cursor-pointer items-start gap-2.5">
          <input
            type="checkbox"
            onChange={() => void markDone(task.id)}
            className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded-sm border-outline-variant accent-[hsl(var(--primary))]"
          />
          <span>
            <span className="voz block text-[14.5px] leading-snug text-on-surface">{task.title}</span>
            {formatDue(task.dueAt) ? <span className="mt-0.5 block text-label-sm text-secondary">{formatDue(task.dueAt)}</span> : null}
          </span>
        </label>
      ))}
    </div>
  );
}
