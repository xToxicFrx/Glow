import type { createServerSupabase } from "@/lib/supabase/server";

type Supabase = ReturnType<typeof createServerSupabase>;

export type SkinStep = { id: string; name: string; timeOfDay: "AM" | "PM" };
export type SkinProduct = {
  id: string;
  name: string;
  category: string | null;
  startedOn: string | null;
};

export async function loadSkinData(supabase: Supabase, userId: string) {
  const [stepsRes, productsRes] = await Promise.all([
    supabase
      .from("skin_routine_steps")
      .select("id, step_name, time_of_day")
      .eq("user_id", userId)
      .eq("active", true)
      .order("time_of_day")
      .order("step_order"),
    supabase
      .from("skin_products")
      .select("id, name, category, started_on")
      .eq("user_id", userId)
      .order("started_on", { ascending: false, nullsFirst: false }),
  ]);

  const steps: SkinStep[] = (stepsRes.data ?? []).map((s) => ({
    id: s.id,
    name: s.step_name,
    timeOfDay: s.time_of_day,
  }));

  const products: SkinProduct[] = (productsRes.data ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    category: p.category,
    startedOn: p.started_on,
  }));

  return {
    amSteps: steps.filter((s) => s.timeOfDay === "AM"),
    pmSteps: steps.filter((s) => s.timeOfDay === "PM"),
    products,
  };
}
