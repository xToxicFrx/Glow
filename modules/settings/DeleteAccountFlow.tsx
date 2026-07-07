"use client";

import { useState } from "react";
import { Card } from "@/components/ui/Card";
import { createClient } from "@/lib/supabase/client";

/** Typed confirmation → POST /api/account/delete → local sign-out. */
export function DeleteAccountFlow() {
  const [phrase, setPhrase] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const armed = phrase.trim() === "DELETE";

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/account/delete", { method: "POST" });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? `Delete failed (${res.status})`);
      }
      await createClient().auth.signOut();
      window.location.href = "/login";
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
      setBusy(false);
    }
  }

  return (
    <Card className="p-5">
      <h2 className="text-headline font-semibold text-red">This is permanent</h2>
      <p className="mt-1.5 text-caption text-label-2">
        Every log, streak, routine and photo is erased and the account is
        removed. There is no undo — export your data first if you want a copy.
      </p>
      <input
        value={phrase}
        onChange={(e) => setPhrase(e.target.value)}
        placeholder='Type "DELETE" to confirm'
        autoCapitalize="characters"
        autoComplete="off"
        className="mt-4 w-full rounded-xl bg-surface-2 px-4 py-3 text-body text-label placeholder:text-label-3 focus:outline-none"
      />
      {error ? <p className="mt-3 text-caption text-red">{error}</p> : null}
      <button
        type="button"
        disabled={!armed || busy}
        onClick={run}
        className="mt-4 w-full rounded-xl bg-red py-3.5 text-body font-semibold text-white disabled:opacity-30"
      >
        {busy ? "Deleting…" : "Delete account & all data"}
      </button>
    </Card>
  );
}
