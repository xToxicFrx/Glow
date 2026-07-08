"use client";

import { useState, useTransition } from "react";
import { Card } from "@/components/ui/Card";
import { Segmented } from "@/components/ui/Segmented";
import { EditableList, type EditableItem } from "@/components/EditableList";
import { SparkleIcon } from "@/components/icons";
import {
  generatePlanDraft,
  type FitnessPlanDraft,
  type NutritionPlanDraft,
  type PlanArea,
  type SkinPlanDraft,
} from "@/modules/plan/actions";
import { addGoal } from "@/modules/fitness/actions";
import { addSkinSteps } from "@/modules/skin/actions";
import { addHabits } from "@/modules/nutrition/actions";
import { todayISO } from "@/lib/dates";
import { MODULE_COLOR } from "@/lib/theme";
import { cn } from "@/lib/cn";

const AREA_OPTIONS = [
  { value: "fitness", label: "Fitness" },
  { value: "skin", label: "Skin" },
  { value: "nutrition", label: "Nutrition" },
] as const;

function toItems(names: string[]): EditableItem[] {
  return names.map((name, i) => ({ id: String(i), name }));
}

/** Draft state as flat editable lists — mirrors the on-save schema per area. */
type DraftState =
  | { area: "fitness"; skillName: string; stages: string[] }
  | { area: "skin"; amSteps: string[]; pmSteps: string[] }
  | { area: "nutrition"; habits: string[] };

function localListOps(
  list: string[],
  setList: (next: string[]) => void,
): Pick<
  React.ComponentProps<typeof EditableList>,
  "items" | "onAdd" | "onRename" | "onMove" | "onRemove"
> {
  return {
    items: toItems(list),
    onAdd: (name) => setList([...list, name]),
    onRename: (id, name) => {
      const i = Number(id);
      setList(list.map((v, idx) => (idx === i ? name : v)));
    },
    onMove: (id, direction) => {
      const i = Number(id);
      const j = direction === "up" ? i - 1 : i + 1;
      if (j < 0 || j >= list.length) return;
      const next = [...list];
      const tmp = next[i];
      next[i] = next[j] as string;
      next[j] = tmp as string;
      setList(next);
    },
    onRemove: (id) => {
      const i = Number(id);
      setList(list.filter((_, idx) => idx !== i));
    },
  };
}

export function PlanGenerator() {
  const [open, setOpen] = useState(false);
  const [area, setArea] = useState<PlanArea>("fitness");
  const [goal, setGoal] = useState("");
  const [draft, setDraft] = useState<DraftState | null>(null);
  const [generating, startGenerate] = useTransition();
  const [saving, startSave] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  function generate() {
    setError(null);
    setDraft(null);
    startGenerate(async () => {
      const result = await generatePlanDraft({ area, goal });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (area === "fitness") {
        const d = result.data as FitnessPlanDraft;
        setDraft({ area, skillName: d.skillName, stages: d.stages });
      } else if (area === "skin") {
        const d = result.data as SkinPlanDraft;
        setDraft({ area, amSteps: d.amSteps, pmSteps: d.pmSteps });
      } else {
        const d = result.data as NutritionPlanDraft;
        setDraft({ area, habits: d.habits });
      }
    });
  }

  function save() {
    if (!draft) return;
    setError(null);
    startSave(async () => {
      const date = todayISO();
      let result;
      if (draft.area === "fitness") {
        result = await addGoal({ name: draft.skillName, stageNames: draft.stages });
      } else if (draft.area === "skin") {
        const results = await Promise.all([
          draft.amSteps.length > 0
            ? addSkinSteps({ date, timeOfDay: "AM", names: draft.amSteps })
            : null,
          draft.pmSteps.length > 0
            ? addSkinSteps({ date, timeOfDay: "PM", names: draft.pmSteps })
            : null,
        ]);
        const failed = results.find((r) => r && !r.ok);
        result = failed ?? { ok: true as const, data: null };
      } else {
        result = await addHabits({ date, names: draft.habits });
      }
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSaved(true);
      setDraft(null);
      setGoal("");
      setTimeout(() => setSaved(false), 2500);
    });
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-3 rounded-2xl bg-surface px-4 py-3.5 text-left"
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-2">
          <SparkleIcon size={17} className="text-glow" />
        </span>
        <span className="flex-1">
          <span className="block text-body">Get a personalized plan</span>
          <span className="block text-caption text-label-2">
            Describe a goal, get a draft routine to review
          </span>
        </span>
      </button>
    );
  }

  return (
    <Card className="p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-headline font-semibold">Personalized plan</h3>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setDraft(null);
            setError(null);
          }}
          className="text-caption font-medium text-label-3"
        >
          Close
        </button>
      </div>

      {!draft ? (
        <div className="space-y-3">
          <Segmented options={AREA_OPTIONS} value={area} onChange={setArea} />
          <textarea
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            placeholder={
              area === "fitness"
                ? "e.g. I want my first muscle-up"
                : area === "skin"
                  ? "e.g. simple routine for dry, sensitive skin"
                  : "e.g. eat more consistently around training"
            }
            rows={3}
            className="w-full resize-none rounded-lg bg-surface-2 px-3 py-2 text-body text-label placeholder:text-label-3 focus:outline-none"
          />
          {error ? <p className="text-caption text-red">{error}</p> : null}
          <button
            type="button"
            disabled={generating || goal.trim().length === 0}
            onClick={generate}
            className="w-full rounded-xl bg-glow py-3 text-body font-semibold text-black disabled:opacity-40"
          >
            {generating ? "Drafting…" : "Generate draft"}
          </button>
          <p className="text-caption2 text-label-3">
            General suggestions, not medical or professional advice. Nothing
            is saved until you review and confirm below.
          </p>
        </div>
      ) : (
        <div className={cn("space-y-4", saving && "opacity-70")}>
          {draft.area === "fitness" ? (
            <>
              <input
                value={draft.skillName}
                onChange={(e) => setDraft({ ...draft, skillName: e.target.value })}
                className="w-full rounded-lg bg-surface-2 px-3 py-2 text-body font-semibold text-label focus:outline-none"
              />
              <div className="rounded-lg bg-surface-2">
                <EditableList
                  placeholder="Add a stage"
                  busy={saving}
                  {...localListOps(draft.stages, (stages) => setDraft({ ...draft, stages }))}
                />
              </div>
            </>
          ) : draft.area === "skin" ? (
            <>
              <div>
                <p className="mb-1.5 text-caption font-semibold uppercase tracking-wide text-label-3">
                  AM
                </p>
                <div className="rounded-lg bg-surface-2">
                  <EditableList
                    placeholder="Add a step"
                    busy={saving}
                    {...localListOps(draft.amSteps, (amSteps) => setDraft({ ...draft, amSteps }))}
                  />
                </div>
              </div>
              <div>
                <p className="mb-1.5 text-caption font-semibold uppercase tracking-wide text-label-3">
                  PM
                </p>
                <div className="rounded-lg bg-surface-2">
                  <EditableList
                    placeholder="Add a step"
                    busy={saving}
                    {...localListOps(draft.pmSteps, (pmSteps) => setDraft({ ...draft, pmSteps }))}
                  />
                </div>
              </div>
            </>
          ) : (
            <div className="rounded-lg bg-surface-2">
              <EditableList
                placeholder="Add a habit"
                busy={saving}
                {...localListOps(draft.habits, (habits) => setDraft({ ...draft, habits }))}
              />
            </div>
          )}

          {error ? <p className="text-caption text-red">{error}</p> : null}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setDraft(null)}
              className="flex-1 rounded-xl bg-surface-2 py-2.5 text-body text-label-2"
            >
              Discard
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={save}
              className="flex-1 rounded-xl py-2.5 text-body font-semibold text-black disabled:opacity-40"
              style={{
                backgroundColor:
                  draft.area === "fitness"
                    ? MODULE_COLOR.fitness
                    : draft.area === "skin"
                      ? MODULE_COLOR.skin
                      : MODULE_COLOR.nutrition,
              }}
            >
              {saving ? "Saving…" : saved ? "Saved" : "Add to my plan"}
            </button>
          </div>
        </div>
      )}
    </Card>
  );
}
