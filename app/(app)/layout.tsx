import { TabBar } from "@/components/TabBar";
import { TimezoneSync } from "@/components/TimezoneSync";
import { QuickLogFab } from "@/modules/quicklog/QuickLogFab";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-[480px]">
      <TimezoneSync />
      {/* pb clears the fixed TabBar; pt respects the notch (spec §6). */}
      <main className="min-h-dvh px-5 pb-36 pt-safe-t">{children}</main>
      {/* Quick log needs a signed-in user; preview mode stays FAB-free. */}
      {isSupabaseConfigured ? <QuickLogFab /> : null}
      <TabBar />
    </div>
  );
}
