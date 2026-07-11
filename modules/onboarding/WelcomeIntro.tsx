"use client";

import { motion } from "framer-motion";
import { Sparkline } from "@/components/charts/Sparkline";
import {
  ShirtIcon,
  DropletIcon,
  DumbbellIcon,
  LeafIcon,
  MicIcon,
  SparkleIcon,
} from "@/components/icons";
import { springStandard, springSnappy } from "@/lib/motion";
import { tapHaptic } from "@/lib/haptics";
import { MODULE_COLOR, GLOW } from "@/lib/theme";
import { GlowAmbient } from "@/modules/onboarding/GlowAmbient";

const MODULE_ICONS = [
  { id: "style", Icon: ShirtIcon, label: "Style" },
  { id: "skin", Icon: DropletIcon, label: "Skin" },
  { id: "fitness", Icon: DumbbellIcon, label: "Fitness" },
  { id: "nutrition", Icon: LeafIcon, label: "Nutrition" },
] as const;

function ValueRow({
  color,
  delay,
  title,
  body,
  children,
}: {
  color: string;
  delay: number;
  title: string;
  body: string;
  children: React.ReactNode;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...springStandard, delay }}
      className="flex gap-3.5"
    >
      <span
        className="flex size-11 shrink-0 items-center justify-center rounded-2xl"
        style={{ backgroundColor: `${color}22`, color }}
      >
        {children}
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <p className="text-body font-medium text-label">{title}</p>
        <p className="mt-0.5 text-caption leading-relaxed text-label-2">{body}</p>
      </div>
    </motion.div>
  );
}

export function WelcomeIntro({ onStart }: { onStart: () => void }) {
  return (
    <div className="relative mx-auto flex min-h-[100svh] w-full max-w-[480px] flex-col px-6 pb-10 pt-safe-t">
      <GlowAmbient />
      <div className="relative flex-1">
        <motion.header
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={springStandard}
          className="pt-16"
        >
          <p className="mb-2 text-caption2 font-semibold uppercase tracking-[0.08em] text-glow">
            Welcome to Glow
          </p>
          <h1 className="font-display text-display font-bold leading-[1.05]">
            Habits in.
            <br />
            Insight out.
          </h1>
          <p className="mt-3 text-body leading-relaxed text-label-2">
            Log your day in seconds. Glow does the noticing — and hands you back
            a clear picture of your own progress.
          </p>
        </motion.header>

        <div className="mt-10 space-y-6">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...springStandard, delay: 0.06 }}
          >
            <div className="flex gap-2.5">
              {MODULE_ICONS.map(({ id, Icon }) => (
                <span
                  key={id}
                  className="flex size-12 flex-1 items-center justify-center rounded-2xl"
                  style={{ backgroundColor: `${MODULE_COLOR[id]}22`, color: MODULE_COLOR[id] }}
                >
                  <Icon size={20} />
                </span>
              ))}
            </div>
            <p className="mt-2.5 text-caption leading-relaxed text-label-2">
              <span className="text-label">Four areas, one rhythm.</span>{" "}
              Style, skin, fitness and nutrition on a single daily list — not
              four apps.
            </p>
          </motion.div>

          <ValueRow
            color={GLOW}
            delay={0.12}
            title="It reads your patterns"
            body="A short, plain-language daily read of how your week is actually going — built only from what you already log."
          >
            <SparkleIcon size={20} />
          </ValueRow>

          <ValueRow
            color={MODULE_COLOR.skin}
            delay={0.18}
            title="Log it by saying it"
            body="Tap the mic and say your day — training, food, routines. Glow drafts the log; you confirm."
          >
            <MicIcon size={20} />
          </ValueRow>

          <ValueRow
            color={MODULE_COLOR.fitness}
            delay={0.24}
            title="A plan that grows with you"
            body="Gentle nudges when you're ready for the next step. Never a target, never pressure."
          >
            <Sparkline
              values={[1, 1.4, 1.3, 2, 2.6, 3.4]}
              color={MODULE_COLOR.fitness}
              width={22}
              height={16}
            />
          </ValueRow>
        </div>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...springStandard, delay: 0.3 }}
        className="relative pt-8"
      >
        <motion.button
          type="button"
          onClick={() => {
            tapHaptic();
            onStart();
          }}
          whileTap={{ scale: 0.97 }}
          transition={springSnappy}
          className="w-full rounded-xl bg-glow py-3.5 text-body font-semibold text-black"
        >
          Get started
        </motion.button>
        <p className="mt-3 text-center text-caption2 text-label-3">
          Private by design — your data stays yours. No feed, no sharing.
        </p>
      </motion.div>
    </div>
  );
}
