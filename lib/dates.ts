// THE day-boundary logic. Every date the app writes or compares goes through
// here: device-local timezone, midnight rollover (docs/PROPOSAL.md §4.2).
// Never use Date#toISOString() for log dates — it silently converts to UTC.

/** ISO date (yyyy-mm-dd) in the device's local timezone. */
export function toLocalISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function todayISO(): string {
  return toLocalISODate(new Date());
}

export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
  date.setDate(date.getDate() + days);
  return toLocalISODate(date);
}

/** The 7 days ending today, oldest first — feeds the WeekStrip. */
export function lastSevenDays(today = todayISO()): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
}

const WEEKDAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"] as const;

/** 0 = Sunday .. 6 = Saturday, from a local-ISO date. */
export function localWeekday(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1).getDay();
}

export function weekdayLetter(iso: string): string {
  return WEEKDAY_LETTERS[localWeekday(iso)] ?? "";
}

/** "Monday, July 7" style header date. */
export function formatHeaderDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

/** "Jul 7" */
export function formatShortDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

/** "Today" / "Yesterday" / "Sat, Jul 5" — for grouped logs. */
export function relativeDayLabel(iso: string, today = todayISO()): string {
  if (iso === today) return "Today";
  if (iso === addDays(today, -1)) return "Yesterday";
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

/**
 * Today's ISO date in an IANA timezone — lets the SERVER render the
 * device's day (the client reports its timezone via the glow-tz cookie;
 * writes always carry a client-computed date, see docs/PROPOSAL.md §4.2).
 */
export function todayInTimeZone(timeZone: string | undefined): string {
  if (!timeZone) return todayISO();
  try {
    // en-CA formats as yyyy-mm-dd.
    return new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
  } catch {
    return todayISO();
  }
}
