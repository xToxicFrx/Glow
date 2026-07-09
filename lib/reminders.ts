"use client";

import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";

// Native-only, like lib/haptics. On web these resolve to no-ops so call sites
// never branch. The evening reminder is a single daily local notification the
// device schedules itself — no server, no push infra, nothing leaves the phone.

const EVENING_ID = 1001;

/** "HH:MM" → {hour, minute}, clamped; defaults to 21:00 on bad input. */
function parseTime(time: string): { hour: number; minute: number } {
  const parts = time.split(":");
  const h = Number.parseInt(parts[0] ?? "", 10);
  const m = Number.parseInt(parts[1] ?? "", 10);
  const hour = Number.isInteger(h) && h >= 0 && h <= 23 ? h : 21;
  const minute = Number.isInteger(m) && m >= 0 && m <= 59 ? m : 0;
  return { hour, minute };
}

export async function scheduleEveningReminder(time: string): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  const { hour, minute } = parseTime(time);
  try {
    const perm = await LocalNotifications.requestPermissions();
    if (perm.display !== "granted") return false;
    await LocalNotifications.cancel({ notifications: [{ id: EVENING_ID }] });
    await LocalNotifications.schedule({
      notifications: [
        {
          id: EVENING_ID,
          title: "Evening check-in",
          body: "A minute to close out today on Glow?",
          schedule: { on: { hour, minute }, allowWhileIdle: true },
        },
      ],
    });
    return true;
  } catch {
    return false;
  }
}

export async function cancelEveningReminder(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await LocalNotifications.cancel({ notifications: [{ id: EVENING_ID }] });
  } catch {
    // ignore — nothing to cancel or plugin unavailable
  }
}
