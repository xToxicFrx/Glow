"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { springSnappy, springGentle, springStandard } from "@/lib/motion";
import { Card } from "@/components/ui/Card";
import { Switch } from "@/components/ui/Switch";
import { MinusIcon, PlusIcon } from "@/components/icons";
import { WelcomeIntro } from "@/modules/onboarding/WelcomeIntro";
import { completeOnboarding } from "@/modules/onboarding/actions";
import { todayISO } from "@/lib/dates";
import { MODULE_COLOR } from "@/lib/theme";

function DraftList({
  items,
  onChange,
  placeholder,
}: {
  items: string[];
  onChange: (next: string[]) => void;
  placeholder: string;
}) {
  const [draft, setDraft] = useState("");

  function add() {
    const name = draft.trim();
    if (!name) return;
    onChange([...items, name]);
    setDraft("");
  }

  return (
    <div className="divide-y">
      {items.map((name, i) => (
        <motion.div
          key={`${name}-${i}`}
          layout
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={springSnappy}
          className="flex items-center gap-3 px-4 py-2.5"
        >
          <span className="w-5 text-caption tabular-nums text-label-3">
            {String(i + 1).padStart(2, "0")}
          </span>
          <span className="flex-1 truncate text-body">{name}</span>
          <motion.button
            type="button"
            aria-label={`Remove ${name}`}
            onClick={() => onChange(items.filter((_, j) => j !== i))}
            whileTap={{ scale: 0.85 }}
            transition={springSnappy}
            className="flex size-7 items-center justify-center rounded-full bg-surface-2 text-red"
          >
            <MinusIcon size={14} />
          </motion.button>
        </motion.div>
      ))}
      <div className="flex items-center gap-3 px-4 py-2">
        <span className="w-5" />
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          placeholder={placeholder}
          className="min-w-0 flex-1 bg-transparent py-1.5 text-body text-label placeholder:text-label-3 focus:outline-none"
        />
        <button
          type="button"
          aria-label="Add"
          onClick={add}
          className="flex size-7 items-center justify-center rounded-full bg-surface-2 text-label-2"
        >
          <PlusIcon size={14} />
        </button>
      </div>
    </div>
  );
}

function SectionLabel({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <div className="mb-2.5 mt-7 flex items-center gap-2 px-1">
      <span className="size-[7px] rounded-full" style={{ backgroundColor: color }} />
      <h2 className="text-caption2 font-semibold uppercase tracking-[0.08em] text-label-2">
        {children}
      </h2>
    </div>
  );
}

/** Staggered spring entrance for each setup section. */
function Reveal({ delay, children }: { delay: number; children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...springStandard, delay }}
    >
      {children}
    </motion.div>
  );
}

export function WelcomeFlow() {
  const router = useRouter();
  const [amSteps, setAmSteps] = useState(["Cleanser", "Moisturizer", "SPF"]);
  const [pmSteps, setPmSteps] = useState(["Cleanser", "Moisturizer"]);
  const [habits, setHabits] = useState([
    "Protein at each meal",
    "Hydrated",
    "Ate before training",
    "Fruit or veg today",
  ]);
  const [fitDaily, setFitDaily] = useState(true);
  const [step, setStep] = useState<"intro" | "setup">("intro");
  const [busy, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await completeOnboarding({
        date: todayISO(),
        amSteps,
        pmSteps,
        habits,
        fitDaily,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.replace("/today");
      router.refresh();
    });
  }

  if (step === "intro") {
    return (
      <AnimatePresence mode="wait">
        <motion.div
          key="intro"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, y: -10 }}
          transition={springGentle}
        >
          <WelcomeIntro onStart={() => setStep("setup")} />
        </motion.div>
      </AnimatePresence>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={springGentle}
      className="mx-auto w-full max-w-[480px] px-5 pb-16 pt-safe-t"
    >
      <header className="pb-2 pt-10">
        <p className="mb-1 text-caption2 font-semibold uppercase tracking-[0.08em] text-glow">
          First launch
        </p>
        <h1 className="font-display text-display font-bold">Make it yours</h1>
        <p className="mt-2 text-caption text-label-2">
          Set your daily routine below. As you log, Glow reads the patterns and
          gives you a short, plain-language look at your own week. Everything
          here stays editable in Settings.
        </p>
      </header>

      <Reveal delay={0.05}>
        <SectionLabel color={MODULE_COLOR.skin}>AM skincare</SectionLabel>
        <Card>
          <DraftList items={amSteps} onChange={setAmSteps} placeholder="Add a step" />
        </Card>
      </Reveal>

      <Reveal delay={0.1}>
        <SectionLabel color={MODULE_COLOR.skin}>PM skincare</SectionLabel>
        <Card>
          <DraftList items={pmSteps} onChange={setPmSteps} placeholder="Add a step" />
        </Card>
      </Reveal>

      <Reveal delay={0.15}>
        <SectionLabel color={MODULE_COLOR.nutrition}>Nutrition habits</SectionLabel>
        <Card>
          <DraftList items={habits} onChange={setHabits} placeholder="Add a habit" />
        </Card>
        <p className="mt-2 px-1 text-caption text-label-3">
          These are simple yes/no habits. Numbers like calories or weight are
          optional and live on their own screens — never mixed into this list.
        </p>
      </Reveal>

      <Reveal delay={0.2}>
        <SectionLabel color={MODULE_COLOR.style}>Style</SectionLabel>
        <Card>
          <div className="flex items-center gap-3 px-4 py-3.5">
            <div className="flex-1">
              <p className="text-body">Fit of the day</p>
              <p className="mt-0.5 text-caption text-label-2">
                A daily photo as part of the streak
              </p>
            </div>
            <Switch checked={fitDaily} onChange={setFitDaily} label="Fit of the day" />
          </div>
        </Card>
      </Reveal>

      {error ? (
        <p className="mt-4 text-center text-caption text-red">{error}</p>
      ) : null}

      <Reveal delay={0.25}>
        <motion.button
          type="button"
          disabled={busy}
          onClick={submit}
          whileTap={{ scale: 0.97 }}
          transition={springSnappy}
          className="mt-8 w-full rounded-xl bg-glow py-3.5 text-body font-semibold text-black disabled:opacity-60"
        >
          {busy ? "Setting up…" : "Start glowing"}
        </motion.button>
      </Reveal>
    </motion.div>
  );
}
