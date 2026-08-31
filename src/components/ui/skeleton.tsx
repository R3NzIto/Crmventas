import { cn } from "@/lib/utils";

/**
 * Placeholder con la forma del contenido que viene. Reemplaza a los textos
 * "Cargando..." : un skeleton que ocupa el mismo espacio evita el salto de
 * layout cuando llegan los datos.
 */
export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div aria-hidden className={cn("animate-pulse rounded bg-surface-container-high", className)} {...props} />;
}

/** Filas de tabla en carga. Respeta el ancho de cada columna. */
export function SkeletonRows({ rows = 5, columns = 5 }: { rows?: number; columns?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, rowIndex) => (
        <tr key={rowIndex} className="border-t border-outline-variant">
          {Array.from({ length: columns }).map((_, columnIndex) => (
            <td key={columnIndex} className="px-4 py-3">
              <Skeleton className={cn("h-4", columnIndex === 0 ? "w-40" : "w-24")} />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

/** Lista de tarjetas o conversaciones en carga. */
export function SkeletonList({ items = 4, className }: { items?: number; className?: string }) {
  return (
    <div className={cn("space-y-px", className)}>
      {Array.from({ length: items }).map((_, index) => (
        <div key={index} className="flex items-start gap-3 p-4">
          <Skeleton className="h-9 w-9 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-3.5 w-1/3" />
            <Skeleton className="h-3 w-2/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Bloque generico para paneles y tableros. */
export function SkeletonPanel({ className }: { className?: string }) {
  return (
    <div className={cn("rounded-lg border border-outline-variant bg-surface-container-lowest p-4", className)}>
      <div className="space-y-3">
        <Skeleton className="h-4 w-1/4" />
        <Skeleton className="h-3 w-2/3" />
        <Skeleton className="h-3 w-1/2" />
      </div>
    </div>
  );
}
