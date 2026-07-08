"use client";

import { useState, useTransition } from "react";
import { addSet, deleteSet } from "@/modules/fitness/actions";
import { PlusIcon, XIcon } from "@/components/icons";
import { cn } from "@/lib/cn";
import type { FitnessSet } from "@/modules/fitness/queries";

/** Groups flat sets by exercise, preserving first-seen order. */
function groupByExercise(sets: FitnessSet[]): [string, FitnessSet[]][] {
  const order: string[] = [];
  const groups = new Map<string, FitnessSet[]>();
  for (const s of sets) {
    if (!groups.has(s.exerciseName)) {
      groups.set(s.exerciseName, []);
      order.push(s.exerciseName);
    }
    groups.get(s.exerciseName)?.push(s);
  }
  return order.map((name) => [name, groups.get(name) ?? []]);
}

export function SessionSets({ sessionId, sets }: { sessionId: string; sets: FitnessSet[] }) {
  const [adding, setAdding] = useState(false);
  const [exercise, setExercise] = useState("");
  const [reps, setReps] = useState("");
  const [weight, setWeight] = useState("");
  const [busy, startTransition] = useTransition();

  const grouped = groupByExercise(sets);

  function submit() {
    const name = exercise.trim();
    if (!name) return;
    startTransition(async () => {
      const result = await addSet({
        sessionId,
        exerciseName: name,
        reps: reps.trim() === "" ? null : Number(reps),
        weightKg: weight.trim() === "" ? null : Number(weight),
      });
      if (result.ok) {
        setReps("");
        setWeight("");
        // Keep exercise name + adding open — logging several sets in a row
        // for the same lift is the common case.
      }
    });
  }

  return (
    <div className={cn("-mx-4 border-t px-4 py-3", busy && "opacity-70")}>
      {grouped.length > 0 ? (
        <div className="space-y-2.5">
          {grouped.map(([name, exSets]) => (
            <div key={name}>
              <p className="text-caption font-medium text-label">{name}</p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {exSets.map((s) => (
                  <span
                    key={s.id}
                    className="group flex items-center gap-1 rounded-full bg-surface-2 py-1 pl-2.5 pr-1 text-caption tabular-nums text-label-2"
                  >
                    {[
                      s.reps !== null ? `${s.reps}×` : null,
                      s.weightKg !== null ? `${s.weightKg}kg` : null,
                    ]
                      .filter(Boolean)
                      .join(" ") || "—"}
                    <button
                      type="button"
                      aria-label="Remove set"
                      onClick={() =>
                        startTransition(async () => {
                          await deleteSet({ id: s.id });
                        })
                      }
                      className="flex size-4 items-center justify-center rounded-full text-label-3"
                    >
                      <XIcon size={10} />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {adding ? (
        <div className="mt-3 flex items-center gap-1.5">
          <input
            value={exercise}
            onChange={(e) => setExercise(e.target.value)}
            placeholder="Exercise"
            className="min-w-0 flex-1 rounded-lg bg-surface-2 px-2.5 py-1.5 text-caption text-label placeholder:text-label-3 focus:outline-none"
          />
          <input
            value={reps}
            onChange={(e) => setReps(e.target.value.replace(/[^\d]/g, ""))}
            placeholder="Reps"
            inputMode="numeric"
            className="w-14 rounded-lg bg-surface-2 px-2 py-1.5 text-center text-caption text-label placeholder:text-label-3 focus:outline-none"
          />
          <input
            value={weight}
            onChange={(e) => setWeight(e.target.value.replace(/[^\d.]/g, ""))}
            placeholder="kg"
            inputMode="decimal"
            className="w-14 rounded-lg bg-surface-2 px-2 py-1.5 text-center text-caption text-label placeholder:text-label-3 focus:outline-none"
          />
          <button
            type="button"
            disabled={busy || exercise.trim().length === 0}
            onClick={submit}
            className="flex size-8 shrink-0 items-center justify-center rounded-full bg-module-fitness text-black disabled:opacity-40"
            aria-label="Add set"
          >
            <PlusIcon size={15} />
          </button>
          <button
            type="button"
            onClick={() => setAdding(false)}
            className="flex size-8 shrink-0 items-center justify-center rounded-full text-label-3"
            aria-label="Close"
          >
            <XIcon size={13} />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="mt-2 flex items-center gap-1 text-caption font-medium text-blue"
        >
          <PlusIcon size={12} />
          Log a set
        </button>
      )}
    </div>
  );
}
