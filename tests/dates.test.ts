import { describe, expect, it } from "vitest";
import {
  addDays,
  formatHeaderDate,
  formatShortDate,
  lastSevenDays,
  relativeDayLabel,
  toLocalISODate,
  todayInTimeZone,
  todayISO,
  weekdayLetter,
} from "@/lib/dates";

describe("local ISO dates", () => {
  it("formats without UTC conversion", () => {
    // A local Date at 00:30 must not roll back a day (toISOString would).
    const justPastMidnight = new Date(2026, 6, 7, 0, 30);
    expect(toLocalISODate(justPastMidnight)).toBe("2026-07-07");
  });

  it("todayISO matches the yyyy-mm-dd shape", () => {
    expect(todayISO()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe("addDays", () => {
  it("crosses month boundaries", () => {
    expect(addDays("2026-06-30", 1)).toBe("2026-07-01");
    expect(addDays("2026-07-01", -1)).toBe("2026-06-30");
  });

  it("crosses year boundaries", () => {
    expect(addDays("2025-12-31", 1)).toBe("2026-01-01");
    expect(addDays("2026-01-01", -1)).toBe("2025-12-31");
  });

  it("handles leap days", () => {
    expect(addDays("2024-02-28", 1)).toBe("2024-02-29");
    expect(addDays("2026-02-28", 1)).toBe("2026-03-01");
  });
});

describe("week helpers", () => {
  it("lastSevenDays returns 7 ascending days ending at the given day", () => {
    const days = lastSevenDays("2026-07-07");
    expect(days).toHaveLength(7);
    expect(days[0]).toBe("2026-07-01");
    expect(days[6]).toBe("2026-07-07");
  });

  it("weekdayLetter", () => {
    expect(weekdayLetter("2026-07-07")).toBe("T"); // Tuesday
    expect(weekdayLetter("2026-07-05")).toBe("S"); // Sunday
    expect(weekdayLetter("2026-07-06")).toBe("M"); // Monday
  });
});

describe("display formats", () => {
  it("formatHeaderDate", () => {
    expect(formatHeaderDate("2026-07-07")).toBe("Tuesday, July 7");
  });

  it("formatShortDate", () => {
    expect(formatShortDate("2026-07-07")).toBe("Jul 7");
  });

  it("relativeDayLabel", () => {
    expect(relativeDayLabel("2026-07-07", "2026-07-07")).toBe("Today");
    expect(relativeDayLabel("2026-07-06", "2026-07-07")).toBe("Yesterday");
    expect(relativeDayLabel("2026-07-04", "2026-07-07")).toBe("Sat, Jul 4");
  });
});

describe("todayInTimeZone", () => {
  it("returns ISO shape for a valid IANA zone", () => {
    expect(todayInTimeZone("Europe/Berlin")).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(todayInTimeZone("Pacific/Kiritimati")).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("far-apart zones differ by at most two calendar days", () => {
    const west = todayInTimeZone("Pacific/Pago_Pago"); // UTC-11
    const east = todayInTimeZone("Pacific/Kiritimati"); // UTC+14
    const diff = Math.abs(
      (new Date(east).getTime() - new Date(west).getTime()) / 86_400_000,
    );
    expect(diff).toBeGreaterThanOrEqual(1);
    expect(diff).toBeLessThanOrEqual(2);
  });

  it("falls back to the local date for invalid or missing zones", () => {
    expect(todayInTimeZone("Not/AZone")).toBe(todayISO());
    expect(todayInTimeZone(undefined)).toBe(todayISO());
  });
});
