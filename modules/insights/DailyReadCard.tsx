"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/Card";
import { SparkleIcon, RefreshIcon, PlusIcon } from "@/components/icons";
import { Sparkline } from "@/components/charts/Sparkline";
import { springSnappy } from "@/lib/motion";
import { tapHaptic, successHaptic } from "@/lib/haptics";
import {
  getOrCreateDailyRead,
  refreshDailyRead,
  applyDailyReadSuggestion,
  type DailyReadResult,
} from "@/modules/insights/dailyRead.actions";
import type { DailyReadMetrics, Spark } from "@/modules/insights/dailyReadMetrics";
import type { DailyReadContent, DailyReadModule } from "@/lib/dailyRead";
import type { ActionResult } from "@/lib/server/require-user";
import { MODULE_COLOR, GLOW } from "@/lib/theme";
import { cn } from "@/lib/cn";

export type DailyReadPhase = "loading" | "ready" | "insufficient" | "error";

function dotColor(module: DailyReadModule): string {
  return module === "overall" ? GLOW : MODULE_COLOR[module];
}

function Dot({ module }: { module: DailyReadModule }) {
  return (
    <span
      className="mt-[7px] size-[7px] shrink-0 rounded-full"
      style={{ backgroundColor: dotColor(module) }}
    />
  );
}

function formatSpark(s: Spark): string {
  const v = s.values[s.values.length - 1] ?? 0;
  const num = s.unit === "kg" ? (Math.round(v * 10) / 10).toString() : Math.round(v).toString();
  return s.unit ? `${num} ${s.unit}` : num;
}

/** Up to three tiny trend tiles from the user's own logged numbers. */
function MetricTiles({ metrics }: { metrics: DailyReadMetrics | null }) {
  const sparks = [metrics?.weight, metrics?.calories, metrics?.lift].filter(
    (s): s is Spark => s != null,
  );
  if (sparks.length === 0) return null;

  return (
    <div className="mt-3.5 flex gap-4 border-t pt-3">
      {sparks.map((s) => (
        <div key={s.label} className="min-w-0 flex-1">
          <p className="truncate text-caption2 font-medium uppercase tracking-[0.06em] text-label-3">
            {s.label}
          </p>
          <div className="mt-1">
            <Sparkline values={s.values} />
          </div>
          <p className="mt-0.5 text-caption tabular-nums text-label-2">
            {formatSpark(s)}
          </p>
        </div>
      ))}
    </div>
  );
}

type ApplyState = "idle" | "applying" | "applied";

/** Presentational — no data fetching, so every state is easy to preview/test. */
export function DailyReadView({
  phase,
  content,
  error,
  refreshing,
  onRefresh,
  metrics = null,
  applyState = "idle",
  applyError = null,
  onApply,
}: {
  phase: DailyReadPhase;
  content: DailyReadContent | null;
  error: string | null;
  refreshing: boolean;
  onRefresh: () => void;
  metrics?: DailyReadMetrics | null;
  applyState?: ApplyState;
  applyError?: string | null;
  onApply?: () => void;
}) {
  const apply = content?.suggestion?.apply ?? null;

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-surface-2">
            <SparkleIcon size={15} className="text-glow" />
          </span>
          <h3 className="text-caption2 font-semibold uppercase tracking-[0.08em] text-label-2">
            Today’s read
          </h3>
        </div>
        {phase === "ready" ? (
          <motion.button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            whileTap={{ scale: 0.88 }}
            transition={springSnappy}
            aria-label="Refresh today’s read"
            className="-mr-1 flex size-8 items-center justify-center rounded-full text-label-3 disabled:opacity-50"
          >
            <RefreshIcon size={16} className={cn(refreshing && "animate-spin")} />
          </motion.button>
        ) : null}
      </div>

      <div className="mt-3">
        {phase === "loading" ? (
          <div className="space-y-2" aria-hidden>
            <div className="h-4 w-3/4 animate-pulse rounded-full bg-surface-2" />
            <div className="h-3 w-full animate-pulse rounded-full bg-surface-2" />
            <div className="h-3 w-5/6 animate-pulse rounded-full bg-surface-2" />
          </div>
        ) : phase === "error" ? (
          <div>
            <p className="text-caption text-label-2">{error}</p>
            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              className="mt-2 text-caption font-medium text-blue disabled:opacity-50"
            >
              {refreshing ? "Trying…" : "Try again"}
            </button>
          </div>
        ) : phase === "insufficient" ? (
          <p className="text-caption text-label-2">
            Log a few days across your modules and your daily read shows up
            here — a plain-language look at your own patterns.
          </p>
        ) : content ? (
          <div className={cn("transition-opacity", refreshing && "opacity-50")}>
            <p className="text-body font-medium text-label">{content.headline}</p>

            <ul className="mt-2.5 space-y-2">
              {content.observations.map((o, i) => (
                <li key={i} className="flex gap-2.5">
                  <Dot module={o.module} />
                  <span className="text-caption leading-relaxed text-label-2">
                    {o.text}
                  </span>
                </li>
              ))}
            </ul>

            <MetricTiles metrics={metrics} />

            {content.suggestion ? (
              <div className="mt-3.5 border-t pt-3">
                <p className="mb-1 text-caption2 font-semibold uppercase tracking-[0.08em] text-label-3">
                  Worth trying
                </p>
                <div className="flex gap-2.5">
                  <Dot module={content.suggestion.module} />
                  <span className="text-caption leading-relaxed text-label">
                    {content.suggestion.text}
                  </span>
                </div>

                {apply ? (
                  <motion.button
                    type="button"
                    onClick={onApply}
                    disabled={applyState !== "idle"}
                    whileTap={applyState === "idle" ? { scale: 0.96 } : undefined}
                    transition={springSnappy}
                    className={cn(
                      "mt-2.5 flex items-center gap-1.5 rounded-full py-1.5 pl-2.5 pr-3 text-caption font-medium",
                      applyState === "applied"
                        ? "bg-surface-2 text-label-2"
                        : "bg-surface-2 text-label",
                    )}
                  >
                    {applyState === "applied" ? (
                      <>
                        <CheckMark />
                        Added
                      </>
                    ) : (
                      <>
                        <PlusIcon size={13} className="text-label-2" />
                        {applyState === "applying" ? "Adding…" : applyLabel(apply.kind)}
                      </>
                    )}
                  </motion.button>
                ) : null}

                {applyError ? (
                  <p className="mt-1.5 text-caption2 text-red">{applyError}</p>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </Card>
  );
}

function applyLabel(kind: "nutrition_habit" | "skin_step"): string {
  return kind === "nutrition_habit" ? "Add habit" : "Add to routine";
}

function CheckMark() {
  return (
    <svg viewBox="0 0 24 24" width={13} height={13} fill="none" aria-hidden>
      <path
        d="M4.5 12.8l4.7 4.7L19.5 6.8"
        stroke="currentColor"
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function DailyReadCard() {
  const router = useRouter();
  const [phase, setPhase] = useState<DailyReadPhase>("loading");
  const [content, setContent] = useState<DailyReadContent | null>(null);
  const [metrics, setMetrics] = useState<DailyReadMetrics | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, startRefresh] = useTransition();
  const [applyState, setApplyState] = useState<ApplyState>("idle");
  const [applyError, setApplyError] = useState<string | null>(null);
  const started = useRef(false);

  function apply(res: ActionResult<DailyReadResult>) {
    if (!res.ok) {
      setError(res.error);
      setPhase("error");
      return;
    }
    if (res.data.status === "insufficient") {
      setPhase("insufficient");
      return;
    }
    setContent(res.data.content);
    setMetrics(res.data.metrics);
    setError(null);
    setApplyState("idle");
    setPhase("ready");
  }

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void (async () => {
      apply(await getOrCreateDailyRead());
    })();
  }, []);

  function refresh() {
    tapHaptic();
    setApplyState("idle");
    setApplyError(null);
    startRefresh(async () => {
      apply(await refreshDailyRead());
    });
  }

  function applySuggestion() {
    const action = content?.suggestion?.apply;
    if (!action || applyState !== "idle") return;
    tapHaptic();
    setApplyError(null);
    setApplyState("applying");
    void (async () => {
      const res = await applyDailyReadSuggestion(action);
      if (res.ok) {
        successHaptic();
        setApplyState("applied");
        router.refresh();
      } else {
        setApplyState("idle");
        setApplyError(res.error);
      }
    })();
  }

  return (
    <DailyReadView
      phase={phase}
      content={content}
      error={error}
      refreshing={refreshing}
      onRefresh={refresh}
      metrics={metrics}
      applyState={applyState}
      applyError={applyError}
      onApply={applySuggestion}
    />
  );
}
