"use client";

import { useState, useTransition } from "react";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/Card";
import { DeleteButton } from "@/components/ui/DeleteButton";
import {
  ChevronDownIcon,
  ChevronUpIcon,
  MinusIcon,
  PlusIcon,
} from "@/components/icons";
import {
  addGoal,
  deleteGoal,
  setGoalStage,
  updateGoalStageMeta,
} from "@/modules/fitness/actions";
import { MODULE_COLOR } from "@/lib/theme";
import { springSnappy } from "@/lib/motion";
import { tapHaptic, successHaptic } from "@/lib/haptics";
import type { FitnessGoal } from "@/modules/fitness/queries";
import { cn } from "@/lib/cn";

function StageDots({ stage, total }: { stage: number; total: number }) {
  return (
    <span className="flex items-center gap-1.5">
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className="size-2 rounded-full"
          style={{
            backgroundColor:
              i < stage ? MODULE_COLOR.fitness : "var(--surface-3)",
          }}
        />
      ))}
    </span>
  );
}

function GoalRow({ goal }: { goal: FitnessGoal }) {
  const [expanded, setExpanded] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [busy, startTransition] = useTransition();
  const current = goal.stages[goal.currentStage - 1];

  function advance() {
    tapHaptic();
    startTransition(async () => {
      const res = await setGoalStage({ id: goal.id, stage: goal.currentStage + 1 });
      if (res.ok) successHaptic();
    });
  }

  return (
    <div className={cn("px-4 py-3.5", busy && "opacity-60")}>
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between gap-3 text-left"
      >
        <p className="min-w-0 flex-1 truncate text-body">{goal.name}</p>
        <StageDots stage={goal.currentStage} total={goal.totalStages} />
        {expanded ? (
          <ChevronUpIcon size={15} className="shrink-0 text-label-3" />
        ) : (
          <ChevronDownIcon size={15} className="shrink-0 text-label-3" />
        )}
      </button>
      <p className="mt-1 text-caption text-label-2">
        Stage {goal.currentStage} of {goal.totalStages}
        {current?.name ? ` — ${current.name}` : ""}
        {goal.achievedAt ? " · achieved" : ""}
      </p>

      {goal.nudge.suggest && !dismissed ? (
        <div className="mt-2.5 rounded-xl bg-surface-2 p-3">
          <p className="text-caption leading-relaxed text-label-2">
            You’ve been on this stage {goal.nudge.daysOnStage} days and training
            regularly.
            {goal.nudge.nextStageName
              ? ` Ready to move to ${goal.nudge.nextStageName}?`
              : " Ready for the next stage?"}
          </p>
          <div className="mt-2.5 flex gap-2">
            <motion.button
              type="button"
              disabled={busy}
              onClick={advance}
              whileTap={{ scale: 0.96 }}
              transition={springSnappy}
              className="rounded-full px-3.5 py-1.5 text-caption font-semibold text-black disabled:opacity-40"
              style={{ backgroundColor: MODULE_COLOR.fitness }}
            >
              Advance
            </motion.button>
            <button
              type="button"
              onClick={() => setDismissed(true)}
              className="rounded-full bg-surface-3 px-3.5 py-1.5 text-caption text-label-2"
            >
              Not yet
            </button>
          </div>
        </div>
      ) : null}

      {expanded ? (
        <div className="mt-3 space-y-3">
          <div className="flex items-center gap-3">
            <span className="text-caption text-label-2">Current stage</span>
            <span className="flex-1" />
            <button
              type="button"
              aria-label="Previous stage"
              disabled={goal.currentStage <= 1 || busy}
              onClick={() =>
                startTransition(async () => {
                  await setGoalStage({ id: goal.id, stage: goal.currentStage - 1 });
                })
              }
              className="flex size-8 items-center justify-center rounded-full bg-surface-2 text-label-2 disabled:opacity-30"
            >
              <MinusIcon size={15} />
            </button>
            <span className="w-6 text-center text-body tabular-nums">
              {goal.currentStage}
            </span>
            <button
              type="button"
              aria-label="Next stage"
              disabled={goal.currentStage >= goal.totalStages || busy}
              onClick={() =>
                startTransition(async () => {
                  await setGoalStage({ id: goal.id, stage: goal.currentStage + 1 });
                })
              }
              className="flex size-8 items-center justify-center rounded-full bg-surface-2 text-label-2 disabled:opacity-30"
            >
              <PlusIcon size={15} />
            </button>
          </div>

          <div className="space-y-2.5">
            {goal.stages.map((stage, i) => (
              <StageEditor key={i} goal={goal} index={i} stage={stage} />
            ))}
          </div>

          <div className="flex justify-end">
            <DeleteButton
              label="Delete goal?"
              onConfirm={() =>
                startTransition(async () => {
                  await deleteGoal({ id: goal.id });
                })
              }
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}

function StageEditor({
  goal,
  index,
  stage,
}: {
  goal: FitnessGoal;
  index: number;
  stage: { name: string; notes: string };
}) {
  const [name, setName] = useState(stage.name);
  const [notes, setNotes] = useState(stage.notes);
  const [, startTransition] = useTransition();

  function save() {
    if (name.trim() === stage.name && notes.trim() === stage.notes) return;
    startTransition(async () => {
      await updateGoalStageMeta({ id: goal.id, index, name, notes });
    });
  }

  const reached = index < goal.currentStage;

  return (
    <div className="flex items-start gap-3">
      <span
        className="mt-2 size-2 shrink-0 rounded-full"
        style={{
          backgroundColor: reached ? MODULE_COLOR.fitness : "var(--surface-3)",
        }}
      />
      <div className="min-w-0 flex-1">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={save}
          className="w-full bg-transparent text-body text-label focus:outline-none"
        />
        <input
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          onBlur={save}
          placeholder="Note"
          className="mt-0.5 w-full bg-transparent text-caption text-label-2 placeholder:text-label-4 focus:outline-none"
        />
      </div>
    </div>
  );
}

export function GoalsSection({ goals }: { goals: FitnessGoal[] }) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [stagesText, setStagesText] = useState("");
  const [busy, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await addGoal({
        name,
        stageNames: stagesText.split("\n"),
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setName("");
      setStagesText("");
      setAdding(false);
    });
  }

  return (
    <>
      <div className="mb-2.5 mt-7 flex items-center justify-between px-1">
        <h2 className="text-caption2 font-semibold uppercase tracking-[0.08em] text-label-2">
          Skill goals
        </h2>
        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          className="flex items-center gap-1 text-caption font-medium text-blue"
        >
          <PlusIcon size={14} />
          {adding ? "Close" : "Add"}
        </button>
      </div>

      <Card className="divide-y">
        {adding ? (
          <div className="space-y-3 px-4 py-3.5">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Skill (e.g. Muscle-up)"
              className="w-full bg-transparent text-body text-label placeholder:text-label-3 focus:outline-none"
            />
            <textarea
              value={stagesText}
              onChange={(e) => setStagesText(e.target.value)}
              placeholder={"Stages, one per line\ne.g.\nHigh pull-ups\nChest to bar\nTransition\nFull muscle-up"}
              rows={4}
              className="w-full resize-none rounded-lg bg-surface-2 px-3 py-2 text-caption text-label placeholder:text-label-3 focus:outline-none"
            />
            {error ? <p className="text-caption text-red">{error}</p> : null}
            <button
              type="button"
              disabled={busy || name.trim().length === 0}
              onClick={submit}
              className="w-full rounded-xl py-2.5 text-body font-semibold text-black disabled:opacity-40"
              style={{ backgroundColor: MODULE_COLOR.fitness }}
            >
              Add goal
            </button>
          </div>
        ) : null}

        {goals.length === 0 && !adding ? (
          <p className="px-4 py-4 text-caption text-label-3">
            No skill goals yet — add a progression you’re working toward.
          </p>
        ) : (
          goals.map((g) => <GoalRow key={g.id} goal={g} />)
        )}
      </Card>

      <p className="mt-3 px-1 text-caption text-label-3">
        A log, not a coach — no targets beyond what you set.
      </p>
    </>
  );
}
