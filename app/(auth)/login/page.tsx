import type { Metadata } from "next";
import { LoginForm } from "@/modules/auth/LoginForm";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col justify-center px-6 pb-24 pt-safe-t">
      <div className="relative mb-12 text-center">
        <span
          aria-hidden
          className="pointer-events-none absolute left-1/2 top-1/2 size-44 -translate-x-1/2 -translate-y-1/2 rounded-full opacity-25 blur-3xl"
          style={{
            background:
              "radial-gradient(circle, #ffd60a 0%, rgba(255,159,10,0.5) 55%, transparent 78%)",
          }}
        />
        <h1 className="relative font-display text-[56px] font-bold leading-none tracking-[-0.03em]">
          Glow
        </h1>
        <p className="relative mt-3 text-caption text-label-2">
          Small daily habits, visible change.
        </p>
      </div>

      <LoginForm configured={isSupabaseConfigured} />
    </div>
  );
}
