import { cn } from "@/lib/cn";

/** Inset-grouped surface, the app's only container shape. */
export function Card({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("overflow-hidden rounded-2xl bg-surface", className)}>
      {children}
    </div>
  );
}
