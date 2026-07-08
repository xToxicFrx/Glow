"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Card } from "@/components/ui/Card";
import { SparkleIcon, RefreshIcon } from "@/components/icons";
import {
  getOrCreateDailyRead,
  refreshDailyRead,
  type DailyReadResult,
} from "@/modules/insights/dailyRead.actions";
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

/** Presentational — no data fetching, so every state is easy to preview/test. */
export function DailyReadView({
  phase,
  content,
  error,
  refreshing,
  onRefresh,
}: {
  phase: DailyReadPhase;
  content: DailyReadContent | null;
  error: string | null;
  refreshing: boolean;
  onRefresh: () => void;
}) {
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
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            aria-label="Refresh today’s read"
            className="-mr-1 flex size-8 items-center justify-center rounded-full text-label-3 disabled:opacity-50"
          >
            <RefreshIcon size={16} className={cn(refreshing && "animate-spin")} />
          </button>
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
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </Card>
  );
}

export function DailyReadCard() {
  const [phase, setPhase] = useState<DailyReadPhase>("loading");
  const [content, setContent] = useState<DailyReadContent | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, startRefresh] = useTransition();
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
    setError(null);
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
    startRefresh(async () => {
      apply(await refreshDailyRead());
    });
  }

  return (
    <DailyReadView
      phase={phase}
      content={content}
      error={error}
      refreshing={refreshing}
      onRefresh={refresh}
    />
  );
}
