// Tiny per-module streak chip. Renders nothing at 0 — a zero would read as
// scolding, which §11 rules out.
export function StreakBadge({ count, color }: { count: number; color: string }) {
  if (count <= 0) return null;
  return (
    <span className="flex items-center gap-1.5 text-caption font-medium text-label-2">
      <span className="size-1.5 rounded-full" style={{ backgroundColor: color }} />
      {count}d
    </span>
  );
}
