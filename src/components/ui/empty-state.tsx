import type { ReactNode } from "react";

type EmptyStateProps = {
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
};

/**
 * Estado vacío reutilizable para listas sin resultados
 * (por ejemplo, "No hay eventos todavía").
 */
export function EmptyState({
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={`border-foreground/25 flex flex-col items-center justify-center gap-2 border border-dashed px-6 py-12 text-center ${className ?? ""}`}
    >
      <span aria-hidden className="bg-azul-senal mb-1 block size-2" />
      <p className="uppercase-señal text-lg font-extrabold tracking-[0.04em]">
        {title}
      </p>
      {description ? (
        <p className="text-foreground/60 max-w-sm text-sm font-medium">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export default EmptyState;
