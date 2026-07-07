"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { springSnappy } from "@/lib/motion";
import { Card } from "@/components/ui/Card";
import { createClient } from "@/lib/supabase/client";

type Mode = "signin" | "signup";

export function LoginForm({ configured }: { configured: boolean }) {
  const router = useRouter();
  const supabase = useMemo(
    () => (configured ? createClient() : null),
    [configured],
  );

  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (!configured || !supabase) {
    return (
      <Card className="p-5">
        <h2 className="text-headline font-semibold">Preview mode</h2>
        <p className="mt-1.5 text-caption text-label-2">
          No Supabase project is connected, so sign-in is off and every screen
          runs on mock data.
        </p>
        <Link
          href="/today"
          className="mt-4 block w-full rounded-xl bg-glow py-3.5 text-center text-body font-semibold text-black"
        >
          Explore the preview
        </Link>
        <p className="mt-3 text-center text-caption2 text-label-3">
          Add keys to .env.local to enable auth — see .env.example
        </p>
      </Card>
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);

    if (mode === "signin") {
      const { error } = await supabase!.auth.signInWithPassword({
        email,
        password,
      });
      if (error) {
        setError(error.message);
        setBusy(false);
        return;
      }
      router.replace("/today");
      router.refresh();
      return;
    }

    const { data, error } = await supabase!.auth.signUp({ email, password });
    if (error) {
      setError(error.message);
      setBusy(false);
      return;
    }
    if (data.session) {
      router.replace("/today");
      router.refresh();
      return;
    }
    // Email confirmation is enabled on the Supabase project.
    setNotice("Almost there — confirm the link in your inbox, then sign in.");
    setMode("signin");
    setBusy(false);
  }

  return (
    <form onSubmit={submit}>
      <Card className="divide-y">
        <input
          type="email"
          required
          autoComplete="email"
          inputMode="email"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full bg-transparent px-4 py-3.5 text-body text-label placeholder:text-label-3 focus:outline-none"
        />
        <input
          type="password"
          required
          minLength={8}
          autoComplete={mode === "signin" ? "current-password" : "new-password"}
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full bg-transparent px-4 py-3.5 text-body text-label placeholder:text-label-3 focus:outline-none"
        />
      </Card>

      {error ? (
        <p className="mt-3 text-center text-caption text-red">{error}</p>
      ) : null}
      {notice ? (
        <p className="mt-3 text-center text-caption text-label-2">{notice}</p>
      ) : null}

      <motion.button
        type="submit"
        disabled={busy}
        whileTap={{ scale: 0.97 }}
        transition={springSnappy}
        className="mt-4 w-full rounded-xl bg-glow py-3.5 text-body font-semibold text-black disabled:opacity-60"
      >
        {busy
          ? "One moment…"
          : mode === "signin"
            ? "Sign in"
            : "Create account"}
      </motion.button>

      <p className="mt-5 text-center text-caption text-label-2">
        {mode === "signin" ? "New here? " : "Have an account? "}
        <button
          type="button"
          className="font-medium text-blue"
          onClick={() => {
            setMode(mode === "signin" ? "signup" : "signin");
            setError(null);
            setNotice(null);
          }}
        >
          {mode === "signin" ? "Create an account" : "Sign in instead"}
        </button>
      </p>
    </form>
  );
}
