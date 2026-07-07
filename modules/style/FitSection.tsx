"use client";

import { useRef, useTransition } from "react";
import { CameraIcon } from "@/components/icons";
import { DeleteButton } from "@/components/ui/DeleteButton";
import { deleteFit, uploadFit } from "@/modules/style/actions";
import { compressImage } from "@/lib/image";
import { formatShortDate, todayISO } from "@/lib/dates";
import type { Fit } from "@/modules/style/queries";
import { cn } from "@/lib/cn";

/** Capture/replace today's fit — <input capture> opens the camera in the Capacitor shell and on mobile Safari. */
export function FitSection({ todayFit }: { todayFit: Fit | null }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, startTransition] = useTransition();

  function pick() {
    inputRef.current?.click();
  }

  function onFile(file: File | undefined) {
    if (!file) return;
    startTransition(async () => {
      const blob = await compressImage(file);
      const formData = new FormData();
      formData.set("date", todayISO());
      formData.set("file", new File([blob], "fit.jpg", { type: "image/jpeg" }));
      await uploadFit(formData);
    });
  }

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          onFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      {todayFit ? (
        <div className="relative overflow-hidden rounded-3xl bg-surface">
          {/* Signed URL from a private bucket — next/image can't optimize these. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={todayFit.url}
            alt={`Fit of ${formatShortDate(todayFit.date)}`}
            className="aspect-[3/4] w-full object-cover"
          />
          <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/70 to-transparent px-4 pb-3 pt-10">
            <span className="text-caption font-medium text-white">
              Today · {formatShortDate(todayFit.date)}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={pick}
                className="rounded-full bg-white/15 px-3 py-1.5 text-caption font-medium text-white backdrop-blur disabled:opacity-50"
              >
                {busy ? "Uploading…" : "Retake"}
              </button>
              <DeleteButton
                onConfirm={() =>
                  startTransition(async () => {
                    await deleteFit({ date: todayISO(), fitDate: todayFit.date });
                  })
                }
              />
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={pick}
          className={cn(
            "flex h-52 w-full flex-col items-center justify-center gap-2.5 rounded-3xl border border-dashed",
            busy && "opacity-60",
          )}
        >
          <CameraIcon size={27} className="text-label-3" />
          <span className="text-body text-label-2">
            {busy ? "Uploading…" : "Add today’s fit"}
          </span>
          <span className="text-caption2 text-label-3">
            Private — stored for your eyes only
          </span>
        </button>
      )}
    </>
  );
}
