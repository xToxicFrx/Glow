"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Card } from "@/components/ui/Card";
import { CheckItem } from "@/components/CheckItem";
import { Switch } from "@/components/ui/Switch";
import { MicIcon, MinusIcon, PlusIcon, SparkleIcon, XIcon } from "@/components/icons";
import { getQuickLogContext, saveQuickLog } from "@/modules/quicklog/actions";
import {
  buildQuickLogDraft,
  draftToSave,
  mergeParsed,
  type ParsedQuickLog,
  type QuickLogContext,
  type QuickLogDraft,
} from "@/lib/quickLog";
import { springGentle, springSnappy, springStandard } from "@/lib/motion";
import { successHaptic, tapHaptic } from "@/lib/haptics";
import { formatHeaderDate, relativeDayLabel, todayISO } from "@/lib/dates";
import { MODULE_COLOR } from "@/lib/theme";
import { cn } from "@/lib/cn";

const MAX_RECORD_MS = 60_000;

type VoiceState = "idle" | "recording" | "thinking";
type SetField = { exercise: string; reps: string; kg: string };
type VoiceTouched = { training: boolean; nutrition: boolean; weight: boolean };

function toInt(s: string): number | null {
  const n = Number(s.trim().replace(",", "."));
  return s.trim() === "" || !Number.isFinite(n) ? null : Math.round(n);
}

function toFloat(s: string): number | null {
  const n = Number(s.trim().replace(",", "."));
  return s.trim() === "" || !Number.isFinite(n) ? null : n;
}

function SectionHead({
  color,
  title,
  trailing,
}: {
  color: string;
  title: string;
  trailing?: React.ReactNode;
}) {
  return (
    <div className="mb-2 mt-6 flex items-center justify-between px-1">
      <div className="flex items-center gap-2">
        <span className="size-[7px] rounded-full" style={{ backgroundColor: color }} />
        <h3 className="text-caption2 font-semibold uppercase tracking-[0.08em] text-label-2">
          {title}
        </h3>
      </div>
      {trailing}
    </div>
  );
}

function NumField({
  label,
  unit,
  value,
  onChange,
  decimal,
}: {
  label: string;
  unit: string;
  value: string;
  onChange: (next: string) => void;
  decimal?: boolean;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-caption2 font-semibold uppercase tracking-wide text-label-3">
        {label}
      </span>
      <span className="flex items-baseline gap-1 rounded-lg bg-surface-2 px-3 py-2">
        <input
          value={value}
          onChange={(e) =>
            onChange(e.target.value.replace(decimal ? /[^\d.,]/g : /[^\d]/g, ""))
          }
          inputMode={decimal ? "decimal" : "numeric"}
          placeholder="—"
          className="w-full min-w-0 bg-transparent text-body tabular-nums text-label placeholder:text-label-3 focus:outline-none"
        />
        <span className="shrink-0 text-caption text-label-3">{unit}</span>
      </span>
    </label>
  );
}

export function QuickLogSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [ctx, setCtx] = useState<QuickLogContext | null>(null);
  const [aiEnabled, setAiEnabled] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // The sheet's editable state, split into inputs; assembleDraft() rebuilds
  // the canonical QuickLogDraft (lib/quickLog.ts) from it for merges + save.
  const [skinAm, setSkinAm] = useState<boolean | null>(null);
  const [skinPm, setSkinPm] = useState<boolean | null>(null);
  const [habitIds, setHabitIds] = useState<Set<string>>(new Set());
  const [stretch, setStretch] = useState<{ sessionId: string; done: boolean }[]>([]);
  const [include, setInclude] = useState({ training: false, nutrition: false, weight: false });
  const [activity, setActivity] = useState("");
  const [duration, setDuration] = useState("");
  const [sets, setSets] = useState<SetField[]>([]);
  const [calories, setCalories] = useState("");
  const [protein, setProtein] = useState("");
  const [carbs, setCarbs] = useState("");
  const [fat, setFat] = useState("");
  const [weight, setWeight] = useState("");
  const [voiceTouched, setVoiceTouched] = useState<VoiceTouched>({
    training: false,
    nutrition: false,
    weight: false,
  });

  const [voice, setVoice] = useState<VoiceState>("idle");
  const [heard, setHeard] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [showTyped, setShowTyped] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const stopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [busy, startSave] = useTransition();
  const [saveError, setSaveError] = useState<string | null>(null);

  function applyDraft(d: QuickLogDraft) {
    setSkinAm(d.skinAm);
    setSkinPm(d.skinPm);
    setHabitIds(new Set(d.habitIds));
    setStretch(d.stretch);
    setInclude({
      training: d.training.include,
      nutrition: d.nutrition.include,
      weight: d.weight.include,
    });
    setActivity(d.training.activity);
    setDuration(d.training.durationMinutes?.toString() ?? "");
    setSets(
      d.training.sets.map((s) => ({
        exercise: s.exercise,
        reps: s.reps?.toString() ?? "",
        kg: s.weightKg?.toString() ?? "",
      })),
    );
    setCalories(d.nutrition.calories?.toString() ?? "");
    setProtein(d.nutrition.proteinG?.toString() ?? "");
    setCarbs(d.nutrition.carbsG?.toString() ?? "");
    setFat(d.nutrition.fatG?.toString() ?? "");
    setWeight(d.weight.weightKg?.toString() ?? "");
  }

  function assembleDraft(): QuickLogDraft {
    return {
      skinAm,
      skinPm,
      habitIds: [...habitIds],
      stretch,
      training: {
        include: include.training,
        activity,
        durationMinutes: toInt(duration),
        sets: sets.map((s) => ({
          exercise: s.exercise,
          reps: toInt(s.reps),
          weightKg: toFloat(s.kg),
        })),
      },
      nutrition: {
        include: include.nutrition,
        calories: toInt(calories),
        proteinG: toInt(protein),
        carbsG: toInt(carbs),
        fatG: toInt(fat),
      },
      weight: { include: include.weight, weightKg: toFloat(weight) },
    };
  }

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setCtx(null);
    setLoadError(null);
    setHeard(null);
    setVoiceError(null);
    setSaveError(null);
    setTyped("");
    setShowTyped(false);
    setVoice("idle");
    setVoiceTouched({ training: false, nutrition: false, weight: false });
    void getQuickLogContext({ date: todayISO() }).then((res) => {
      if (cancelled) return;
      if (!res.ok) {
        setLoadError(res.error);
        return;
      }
      applyDraft(buildQuickLogDraft(res.data.context));
      setCtx(res.data.context);
      setAiEnabled(res.data.aiEnabled);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
      recorderRef.current?.stream.getTracks().forEach((t) => t.stop());
      recorderRef.current = null;
    };
  }, [open]);

  function mergeIntoSheet(parsed: ParsedQuickLog) {
    applyDraft(mergeParsed(assembleDraft(), parsed));
    setVoiceTouched((v) => ({
      training: v.training || parsed.training !== null,
      nutrition: v.nutrition || parsed.nutrition !== null,
      weight: v.weight || parsed.weightKg !== null,
    }));
    setHeard(parsed.summary || null);
  }

  async function submitNote(form: FormData) {
    setVoice("thinking");
    setVoiceError(null);
    try {
      const res = await fetch("/api/quicklog/parse", { method: "POST", body: form });
      const json = (await res.json()) as {
        error?: string;
        parsed?: ParsedQuickLog;
        transcript?: string;
      };
      if (!res.ok || !json.parsed) {
        setVoiceError(json.error ?? "Something went wrong — try again.");
      } else {
        mergeIntoSheet(json.parsed);
        successHaptic();
      }
    } catch {
      setVoiceError("Something went wrong — try again.");
    }
    setVoice("idle");
  }

  async function startRecording() {
    setVoiceError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = ["audio/webm", "audio/mp4", "audio/ogg"].find((t) =>
        MediaRecorder.isTypeSupported(t),
      );
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        recorderRef.current = null;
        const type = recorder.mimeType || "audio/webm";
        const ext = type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm";
        const form = new FormData();
        form.append("audio", new File(chunks, `note.${ext}`, { type }));
        void submitNote(form);
      };
      recorder.start();
      recorderRef.current = recorder;
      setVoice("recording");
      tapHaptic();
      stopTimerRef.current = setTimeout(stopRecording, MAX_RECORD_MS);
    } catch {
      setVoiceError("Microphone not available — type it below instead.");
      setShowTyped(true);
    }
  }

  function stopRecording() {
    if (stopTimerRef.current) clearTimeout(stopTimerRef.current);
    if (recorderRef.current?.state === "recording") {
      tapHaptic();
      recorderRef.current.stop();
    }
  }

  function submitTyped() {
    const note = typed.trim();
    if (!note || voice !== "idle") return;
    const form = new FormData();
    form.append("text", note);
    setTyped("");
    void submitNote(form);
  }

  function checkAll() {
    tapHaptic();
    if (skinAm !== null) setSkinAm(true);
    if (skinPm !== null) setSkinPm(true);
    if (ctx) setHabitIds(new Set(ctx.habits.map((h) => h.id)));
    setStretch((list) => list.map((s) => ({ ...s, done: true })));
  }

  function save() {
    if (!ctx) return;
    setSaveError(null);
    startSave(async () => {
      const result = await saveQuickLog(draftToSave(assembleDraft(), ctx));
      if (!result.ok) {
        setSaveError(result.error);
        return;
      }
      successHaptic();
      router.refresh();
      onClose();
    });
  }

  const checksTotal =
    (skinAm !== null ? 1 : 0) +
    (skinPm !== null ? 1 : 0) +
    (ctx?.habits.length ?? 0) +
    stretch.length;
  const checksDone =
    (skinAm ? 1 : 0) +
    (skinPm ? 1 : 0) +
    habitIds.size +
    stretch.filter((s) => s.done).length;

  return (
    <AnimatePresence>
      {open ? (
        <>
          <motion.button
            key="backdrop"
            type="button"
            aria-label="Close quick log"
            className="fixed inset-0 z-50 bg-black/60"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            key="panel"
            className="fixed inset-x-0 bottom-0 z-50"
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={springGentle}
          >
            <div className="mx-auto flex max-h-[88dvh] w-full max-w-[480px] flex-col overflow-hidden rounded-t-[28px] bg-[#161618]">
              <div className="mx-auto mt-2.5 h-[5px] w-9 shrink-0 rounded-full bg-surface-3" />
              <header className="flex items-center justify-between px-5 pb-1 pt-3">
                <div>
                  <h2 className="font-display text-title3 font-semibold">Quick log</h2>
                  <p className="text-caption text-label-2">
                    {formatHeaderDate(todayISO())}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close"
                  onClick={onClose}
                  className="flex size-8 items-center justify-center rounded-full bg-surface-2 text-label-2"
                >
                  <XIcon size={15} />
                </button>
              </header>

              <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">
                {loadError ? (
                  <p className="py-10 text-center text-caption text-red">{loadError}</p>
                ) : !ctx ? (
                  <div className="space-y-3 py-6">
                    {[64, 180, 120].map((h, i) => (
                      <div
                        key={i}
                        className="animate-pulse rounded-2xl bg-surface"
                        style={{ height: h }}
                      />
                    ))}
                  </div>
                ) : (
                  <>
                    {aiEnabled ? (
                      <Card className="mt-3 px-4 py-5">
                        <div className="flex flex-col items-center">
                          <motion.button
                            type="button"
                            aria-label={
                              voice === "recording" ? "Stop recording" : "Start voice log"
                            }
                            onClick={() =>
                              voice === "recording" ? stopRecording() : void startRecording()
                            }
                            disabled={voice === "thinking"}
                            whileTap={{ scale: 0.92 }}
                            transition={springSnappy}
                            className={cn(
                              "relative flex size-16 items-center justify-center rounded-full text-black",
                              voice === "recording" ? "bg-red" : "bg-glow",
                              voice === "thinking" && "opacity-60",
                            )}
                          >
                            {voice === "recording" ? (
                              <motion.span
                                className="absolute inset-0 rounded-full bg-red"
                                animate={{ scale: [1, 1.35], opacity: [0.45, 0] }}
                                transition={{ duration: 1.4, repeat: Infinity, ease: "easeOut" }}
                              />
                            ) : null}
                            {voice === "recording" ? (
                              <span className="relative size-5 rounded-[5px] bg-black/85" />
                            ) : (
                              <MicIcon size={26} className="relative" strokeWidth={2} />
                            )}
                          </motion.button>
                          <p className="mt-3 text-center text-caption text-label-2">
                            {voice === "recording"
                              ? "Listening — tap to stop"
                              : voice === "thinking"
                                ? "Making sense of it…"
                                : "Say your day — training, food, routines. It fills the form; you save."}
                          </p>
                          {heard ? (
                            <motion.p
                              initial={{ opacity: 0, y: 6 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={springStandard}
                              className="mt-3 flex items-start gap-2 rounded-xl bg-surface-2 px-3 py-2 text-caption text-label"
                            >
                              <SparkleIcon size={14} className="mt-0.5 shrink-0 text-glow" />
                              <span>{heard}</span>
                            </motion.p>
                          ) : null}
                          {voiceError ? (
                            <p className="mt-3 text-center text-caption text-red">{voiceError}</p>
                          ) : null}
                          {showTyped ? (
                            <div className="mt-3 flex w-full items-center gap-2 rounded-xl bg-surface-2 px-3 py-1.5">
                              <input
                                value={typed}
                                onChange={(e) => setTyped(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    submitTyped();
                                  }
                                }}
                                placeholder="Type your day instead…"
                                className="min-w-0 flex-1 bg-transparent py-1 text-body text-label placeholder:text-label-3 focus:outline-none"
                              />
                              <button
                                type="button"
                                aria-label="Parse note"
                                onClick={submitTyped}
                                disabled={voice !== "idle" || typed.trim() === ""}
                                className="flex size-7 shrink-0 items-center justify-center rounded-full bg-glow text-black disabled:opacity-40"
                              >
                                <PlusIcon size={14} />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setShowTyped(true)}
                              className="mt-2 text-caption text-label-3"
                            >
                              or type it instead
                            </button>
                          )}
                        </div>
                      </Card>
                    ) : null}

                    {checksTotal > 0 ? (
                      <>
                        <SectionHead
                          color={MODULE_COLOR.skin}
                          title={`Today's checks · ${checksDone}/${checksTotal}`}
                          trailing={
                            checksDone < checksTotal ? (
                              <button
                                type="button"
                                onClick={checkAll}
                                className="text-caption font-medium text-glow"
                              >
                                Check all
                              </button>
                            ) : null
                          }
                        />
                        <Card className="divide-y">
                          {skinAm !== null && ctx.skin.am ? (
                            <CheckItem
                              title="AM routine"
                              detail={ctx.skin.am.steps.join(" · ")}
                              color={MODULE_COLOR.skin}
                              checked={skinAm}
                              onToggle={() => setSkinAm((v) => !v)}
                            />
                          ) : null}
                          {skinPm !== null && ctx.skin.pm ? (
                            <CheckItem
                              title="PM routine"
                              detail={ctx.skin.pm.steps.join(" · ")}
                              color={MODULE_COLOR.skin}
                              checked={skinPm}
                              onToggle={() => setSkinPm((v) => !v)}
                            />
                          ) : null}
                          {stretch.map((s, i) => (
                            <CheckItem
                              key={s.sessionId}
                              title="Stretch after training"
                              detail={ctx.stretch[i]?.label}
                              color={MODULE_COLOR.fitness}
                              checked={s.done}
                              onToggle={() =>
                                setStretch((list) =>
                                  list.map((x) =>
                                    x.sessionId === s.sessionId ? { ...x, done: !x.done } : x,
                                  ),
                                )
                              }
                            />
                          ))}
                          {ctx.habits.map((h) => (
                            <CheckItem
                              key={h.id}
                              title={h.name}
                              color={MODULE_COLOR.nutrition}
                              checked={habitIds.has(h.id)}
                              onToggle={() =>
                                setHabitIds((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(h.id)) next.delete(h.id);
                                  else next.add(h.id);
                                  return next;
                                })
                              }
                            />
                          ))}
                        </Card>
                      </>
                    ) : null}

                    <SectionHead
                      color={MODULE_COLOR.fitness}
                      title="Training"
                      trailing={
                        <Switch
                          checked={include.training}
                          onChange={(next) => setInclude((v) => ({ ...v, training: next }))}
                          label="Log a training session"
                        />
                      }
                    />
                    <Card className="px-4 py-3.5">
                      {include.training ? (
                        <div className="space-y-3">
                          <div className="flex gap-3">
                            <label className="flex min-w-0 flex-1 flex-col gap-1">
                              <span className="text-caption2 font-semibold uppercase tracking-wide text-label-3">
                                Activity
                              </span>
                              <input
                                value={activity}
                                onChange={(e) => setActivity(e.target.value)}
                                placeholder="Calisthenics, run…"
                                className="rounded-lg bg-surface-2 px-3 py-2 text-body text-label placeholder:text-label-3 focus:outline-none"
                              />
                            </label>
                            <div className="w-24 shrink-0">
                              <NumField
                                label="Length"
                                unit="min"
                                value={duration}
                                onChange={setDuration}
                              />
                            </div>
                          </div>
                          {sets.length > 0 ? (
                            <div className="space-y-1.5">
                              {sets.map((s, i) => (
                                <div key={i} className="flex items-center gap-2">
                                  <input
                                    value={s.exercise}
                                    onChange={(e) =>
                                      setSets((list) =>
                                        list.map((x, j) =>
                                          j === i ? { ...x, exercise: e.target.value } : x,
                                        ),
                                      )
                                    }
                                    placeholder="Exercise"
                                    className="min-w-0 flex-1 rounded-lg bg-surface-2 px-3 py-1.5 text-caption text-label placeholder:text-label-3 focus:outline-none"
                                  />
                                  <input
                                    value={s.reps}
                                    onChange={(e) =>
                                      setSets((list) =>
                                        list.map((x, j) =>
                                          j === i
                                            ? { ...x, reps: e.target.value.replace(/[^\d]/g, "") }
                                            : x,
                                        ),
                                      )
                                    }
                                    inputMode="numeric"
                                    placeholder="reps"
                                    className="w-14 shrink-0 rounded-lg bg-surface-2 px-2 py-1.5 text-center text-caption tabular-nums text-label placeholder:text-label-3 focus:outline-none"
                                  />
                                  <input
                                    value={s.kg}
                                    onChange={(e) =>
                                      setSets((list) =>
                                        list.map((x, j) =>
                                          j === i
                                            ? { ...x, kg: e.target.value.replace(/[^\d.,]/g, "") }
                                            : x,
                                        ),
                                      )
                                    }
                                    inputMode="decimal"
                                    placeholder="kg"
                                    className="w-16 shrink-0 rounded-lg bg-surface-2 px-2 py-1.5 text-center text-caption tabular-nums text-label placeholder:text-label-3 focus:outline-none"
                                  />
                                  <button
                                    type="button"
                                    aria-label="Remove set"
                                    onClick={() =>
                                      setSets((list) => list.filter((_, j) => j !== i))
                                    }
                                    className="flex size-7 shrink-0 items-center justify-center rounded-full bg-surface-2 text-red"
                                  >
                                    <MinusIcon size={13} />
                                  </button>
                                </div>
                              ))}
                            </div>
                          ) : null}
                          <button
                            type="button"
                            onClick={() =>
                              setSets((list) => [...list, { exercise: "", reps: "", kg: "" }])
                            }
                            className="flex items-center gap-1.5 text-caption font-medium text-label-2"
                          >
                            <PlusIcon size={13} /> Add set
                          </button>
                          {ctx.todaySessionCount > 0 ? (
                            <p className="text-caption text-label-3">
                              {ctx.todaySessionCount} session
                              {ctx.todaySessionCount > 1 ? "s" : ""} already logged today — this
                              adds another.
                            </p>
                          ) : null}
                        </div>
                      ) : ctx.lastSession ? (
                        <button
                          type="button"
                          onClick={() => {
                            tapHaptic();
                            setInclude((v) => ({ ...v, training: true }));
                          }}
                          className="flex w-full items-center justify-between gap-3 text-left"
                        >
                          <span className="min-w-0">
                            <span className="block text-body text-label">
                              Repeat last session
                            </span>
                            <span className="mt-0.5 block truncate text-caption text-label-2">
                              {[
                                ctx.lastSession.activity ?? "Session",
                                ctx.lastSession.durationMinutes
                                  ? `${ctx.lastSession.durationMinutes} min`
                                  : null,
                                ctx.lastSession.sets.length > 0
                                  ? `${ctx.lastSession.sets.length} sets`
                                  : null,
                                relativeDayLabel(ctx.lastSession.date),
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </span>
                          </span>
                          <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-surface-2 text-label-2">
                            <PlusIcon size={14} />
                          </span>
                        </button>
                      ) : (
                        <p className="text-caption text-label-3">
                          Flip the switch to log today&apos;s training — everything stays editable.
                        </p>
                      )}
                    </Card>

                    <SectionHead
                      color={MODULE_COLOR.nutrition}
                      title="Calories & macros"
                      trailing={
                        <Switch
                          checked={include.nutrition}
                          onChange={(next) => setInclude((v) => ({ ...v, nutrition: next }))}
                          label="Log nutrition numbers"
                        />
                      }
                    />
                    <Card className={cn("px-4 py-3.5", !include.nutrition && "opacity-60")}>
                      <div className="grid grid-cols-4 gap-2">
                        <NumField label="Kcal" unit="" value={calories} onChange={setCalories} />
                        <NumField label="Protein" unit="g" value={protein} onChange={setProtein} />
                        <NumField label="Carbs" unit="g" value={carbs} onChange={setCarbs} />
                        <NumField label="Fat" unit="g" value={fat} onChange={setFat} />
                      </div>
                      <p className="mt-2.5 text-caption text-label-3">
                        {voiceTouched.nutrition
                          ? "Drafted from what you said — check the numbers before saving."
                          : ctx.todayNutrition
                            ? "Today's log — edits overwrite it."
                            : ctx.lastNutrition
                              ? `Prefilled from ${relativeDayLabel(ctx.lastNutrition.date).toLowerCase()} — switch on to save for today.`
                              : "Optional, whatever you tracked."}
                      </p>
                    </Card>

                    <SectionHead
                      color={MODULE_COLOR.style}
                      title="Weight"
                      trailing={
                        <Switch
                          checked={include.weight}
                          onChange={(next) => setInclude((v) => ({ ...v, weight: next }))}
                          label="Log weight"
                        />
                      }
                    />
                    <Card className={cn("px-4 py-3.5", !include.weight && "opacity-60")}>
                      <div className="w-32">
                        <NumField
                          label="Weight"
                          unit="kg"
                          value={weight}
                          onChange={setWeight}
                          decimal
                        />
                      </div>
                      <p className="mt-2.5 text-caption text-label-3">
                        {voiceTouched.weight
                          ? "Drafted from what you said."
                          : ctx.todayWeightKg !== null
                            ? "Today's entry — edits overwrite it."
                            : ctx.lastWeight
                              ? `Last: ${ctx.lastWeight.weightKg} kg, ${relativeDayLabel(ctx.lastWeight.date).toLowerCase()}.`
                              : "Optional."}
                      </p>
                    </Card>
                  </>
                )}
              </div>

              {ctx ? (
                <div className="shrink-0 border-t px-5 pb-[calc(env(safe-area-inset-bottom)+16px)] pt-3">
                  {saveError ? (
                    <p className="mb-2 text-center text-caption text-red">{saveError}</p>
                  ) : null}
                  <motion.button
                    type="button"
                    disabled={busy}
                    onClick={save}
                    whileTap={{ scale: 0.97 }}
                    transition={springSnappy}
                    className="w-full rounded-xl bg-glow py-3.5 text-body font-semibold text-black disabled:opacity-60"
                  >
                    {busy ? "Saving…" : "Save day"}
                  </motion.button>
                </div>
              ) : null}
            </div>
          </motion.div>
        </>
      ) : null}
    </AnimatePresence>
  );
}
