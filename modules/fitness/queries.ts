import type { createServerSupabase } from "@/lib/supabase/server";
import { addDays } from "@/lib/dates";
import { stageAdvanceNudge, type StageNudge } from "@/lib/adaptivePlan";

type Supabase = ReturnType<typeof createServerSupabase>;

export type FitnessSet = {
  id: string;
  exerciseName: string;
  setOrder: number;
  reps: number | null;
  weightKg: number | null;
};

export type FitnessSession = {
  id: string;
  date: string;
  activity: string | null;
  durationMinutes: number | null;
  mobilityDone: boolean;
  notes: string | null;
  sets: FitnessSet[];
};

export type FitnessGoal = {
  id: string;
  name: string;
  currentStage: number;
  totalStages: number;
  stages: { name: string; notes: string }[];
  achievedAt: string | null;
  nudge: StageNudge;
};

export async function loadFitnessData(
  supabase: Supabase,
  userId: string,
  todayIso: string,
) {
  const [sessionsRes, goalsRes] = await Promise.all([
    supabase
      .from("fitness_sessions")
      .select("id, session_date, activity_type, duration_minutes, mobility_done, notes")
      .eq("user_id", userId)
      .gte("session_date", addDays(todayIso, -30))
      .order("session_date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("fitness_goals")
      .select("id, skill_name, current_stage, total_stages, stages, achieved_at, stage_started_at")
      .eq("user_id", userId)
      .order("created_at"),
  ]);

  // Overall training consistency drives the adaptive nudge (same for every
  // goal): how many sessions in the last 14 days.
  const since14 = addDays(todayIso, -13);
  const sessionsLast14 = (sessionsRes.data ?? []).filter(
    (s) => s.session_date >= since14,
  ).length;

  const sessionIds = (sessionsRes.data ?? []).map((s) => s.id);
  const setsRes =
    sessionIds.length > 0
      ? await supabase
          .from("fitness_sets")
          .select("id, session_id, exercise_name, set_order, reps, weight_kg")
          .in("session_id", sessionIds)
          .order("set_order")
      : { data: [] as { id: string; session_id: string; exercise_name: string; set_order: number; reps: number | null; weight_kg: number | null }[] };

  const setsBySession = new Map<string, FitnessSet[]>();
  for (const row of setsRes.data ?? []) {
    const list = setsBySession.get(row.session_id) ?? [];
    list.push({
      id: row.id,
      exerciseName: row.exercise_name,
      setOrder: row.set_order,
      reps: row.reps,
      weightKg: row.weight_kg,
    });
    setsBySession.set(row.session_id, list);
  }

  const sessions: FitnessSession[] = (sessionsRes.data ?? []).map((s) => ({
    id: s.id,
    date: s.session_date,
    activity: s.activity_type,
    durationMinutes: s.duration_minutes,
    mobilityDone: s.mobility_done,
    notes: s.notes,
    sets: setsBySession.get(s.id) ?? [],
  }));

  const goals: FitnessGoal[] = (goalsRes.data ?? []).map((g) => {
    const raw = Array.isArray(g.stages) ? g.stages : [];
    const stages = Array.from({ length: g.total_stages }, (_, i) => {
      const entry = raw[i];
      const record =
        entry && typeof entry === "object" && !Array.isArray(entry)
          ? (entry as Record<string, unknown>)
          : {};
      return {
        name: typeof record.name === "string" ? record.name : `Stage ${i + 1}`,
        notes: typeof record.notes === "string" ? record.notes : "",
      };
    });
    const nextStageName = stages[g.current_stage]?.name ?? "";
    return {
      id: g.id,
      name: g.skill_name,
      currentStage: g.current_stage,
      totalStages: g.total_stages,
      stages,
      achievedAt: g.achieved_at,
      nudge: stageAdvanceNudge({
        currentStage: g.current_stage,
        totalStages: g.total_stages,
        stageStartedAtIso: g.stage_started_at,
        nextStageName,
        sessionsLast14,
        todayIso,
      }),
    };
  });

  return { sessions, goals };
}
