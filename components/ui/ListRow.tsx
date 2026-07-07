import Link from "next/link";
import { cn } from "@/lib/cn";
import { ChevronRightIcon } from "@/components/icons";

/** iOS settings-style row; stack inside a Card with divide-y. */
export function ListRow({
  title,
  detail,
  leading,
  trailing,
  disabled,
  className,
  href,
}: {
  title: string;
  detail?: string;
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
  disabled?: boolean;
  className?: string;
  /** Renders the row as a navigation link. */
  href?: string;
}) {
  const content = (
    <>
      {leading}
      <div className="min-w-0 flex-1">
        <p className="truncate text-body">{title}</p>
        {detail ? (
          <p className="mt-0.5 truncate text-caption text-label-2">{detail}</p>
        ) : null}
      </div>
      {trailing ?? <ChevronRightIcon size={17} className="shrink-0 text-label-3" />}
    </>
  );

  const classes = cn(
    "flex min-h-[52px] items-center gap-3 px-4 py-3",
    disabled && "opacity-45",
    className,
  );

  if (href && !disabled) {
    return (
      <Link href={href} className={classes}>
        {content}
      </Link>
    );
  }
  return <div className={classes}>{content}</div>;
}

/** "Phase 3" etc. — marks rows that exist in the design but aren't wired yet. */
export function SoonPill({ label = "Phase 3" }: { label?: string }) {
  return (
    <span className="shrink-0 rounded-md bg-surface-2 px-1.5 py-0.5 text-caption2 font-medium text-label-3">
      {label}
    </span>
  );
}
