"use client";

import { useEffect } from "react";

/**
 * Reports the device's IANA timezone via cookie so server components can
 * render the device's "today" (writes always carry a client-computed date —
 * docs/PROPOSAL.md §4.2).
 */
export function TimezoneSync() {
  useEffect(() => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (tz) {
        document.cookie = `glow-tz=${tz}; path=/; max-age=31536000; samesite=lax`;
      }
    } catch {
      // No timezone cookie — the server falls back to its own clock.
    }
  }, []);
  return null;
}
