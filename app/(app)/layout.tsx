import { TabBar } from "@/components/TabBar";
import { TimezoneSync } from "@/components/TimezoneSync";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-[480px]">
      <TimezoneSync />
      {/* pb clears the fixed TabBar; pt respects the notch (spec §6). */}
      <main className="min-h-dvh px-5 pb-36 pt-safe-t">{children}</main>
      <TabBar />
    </div>
  );
}
