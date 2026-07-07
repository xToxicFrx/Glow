import { cn } from "@/lib/cn";

// iOS large-title pattern: small uppercase eyebrow, display-weight title,
// optional trailing control (44px hit target belongs to the caller).
export function ScreenHeader({
  eyebrow,
  eyebrowClassName,
  title,
  trailing,
}: {
  eyebrow?: string;
  eyebrowClassName?: string;
  title: string;
  trailing?: React.ReactNode;
}) {
  return (
    <header className="flex items-end justify-between pb-5 pt-4">
      <div>
        {eyebrow ? (
          <p
            className={cn(
              "mb-1 text-caption2 font-semibold uppercase tracking-[0.08em]",
              eyebrowClassName ?? "text-label-2",
            )}
          >
            {eyebrow}
          </p>
        ) : null}
        <h1 className="font-display text-display font-bold">{title}</h1>
      </div>
      {trailing ? <div className="pb-1">{trailing}</div> : null}
    </header>
  );
}
