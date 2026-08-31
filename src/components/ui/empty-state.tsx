import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  /** Accion principal. Sin ella el estado solo informa. */
  action?: React.ReactNode;
  className?: string;
  compact?: boolean;
}

/**
 * Estado vacio compuesto. Reemplaza a los parrafos sueltos tipo
 * "No hay resultados": una pantalla vacia es la primera impresion de una
 * seccion, y conviene que diga que hacer, no solo que no hay nada.
 */
export function EmptyState({ icon: Icon, title, description, action, className, compact = false }: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center",
        compact ? "gap-2 px-4 py-8" : "gap-3 px-6 py-14",
        className
      )}
    >
      <span
        className={cn(
          "flex items-center justify-center rounded-xl bg-surface-container text-secondary",
          compact ? "h-9 w-9" : "h-12 w-12"
        )}
      >
        <Icon className={compact ? "h-4 w-4" : "h-5 w-5"} strokeWidth={1.5} />
      </span>
      <div className="space-y-1">
        <p className={cn("font-semibold text-on-surface", compact ? "text-body-sm" : "text-body-lg")}>{title}</p>
        <p className="mx-auto max-w-sm text-body-sm leading-relaxed text-secondary">{description}</p>
      </div>
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  );
}
