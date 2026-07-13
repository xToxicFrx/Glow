"use client";

import { useEffect, useRef, useState } from "react";

// Camera barcode scanning via the BarcodeDetector API (Chrome/Android; not
// Safari), with a manual code field that always works. The parent owns the
// lookup — this component only surfaces a code string.

type DetectedBarcode = { rawValue: string };
type BarcodeDetectorInstance = {
  detect(source: HTMLVideoElement): Promise<DetectedBarcode[]>;
};
type BarcodeDetectorCtor = new (options?: {
  formats?: string[];
}) => BarcodeDetectorInstance;

function getDetectorCtor(): BarcodeDetectorCtor | null {
  return (
    (globalThis as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector ?? null
  );
}

export function BarcodeScan({
  onCode,
  disabled,
}: {
  onCode: (code: string) => void;
  disabled?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const firedRef = useRef(false);
  const [cameraState, setCameraState] = useState<"starting" | "on" | "off">("starting");
  const [manual, setManual] = useState("");

  useEffect(() => {
    const Detector = getDetectorCtor();
    if (!Detector || !navigator.mediaDevices?.getUserMedia) {
      setCameraState("off");
      return;
    }

    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;
    let cancelled = false;

    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
        });
        if (cancelled || !videoRef.current) return;
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setCameraState("on");

        const detector = new Detector({
          formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128"],
        });
        timer = setInterval(async () => {
          if (firedRef.current || !videoRef.current) return;
          try {
            const codes = await detector.detect(videoRef.current);
            const code = codes.find((c) => /^\d{6,14}$/.test(c.rawValue))?.rawValue;
            if (code && !firedRef.current) {
              firedRef.current = true;
              onCode(code);
            }
          } catch {
            // detection errors on individual frames are noise — keep scanning
          }
        }, 350);
      } catch {
        if (!cancelled) setCameraState("off");
      }
    })();

    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function submitManual() {
    const code = manual.trim();
    if (/^\d{6,14}$/.test(code)) onCode(code);
  }

  return (
    <div>
      {cameraState !== "off" ? (
        <div className="relative overflow-hidden rounded-xl bg-black">
          {/* eslint-disable-next-line jsx-a11y/media-has-caption -- live camera feed */}
          <video ref={videoRef} playsInline muted className="h-44 w-full object-cover" />
          <div className="pointer-events-none absolute inset-x-10 top-1/2 h-16 -translate-y-1/2 rounded-lg border border-white/50" />
          {cameraState === "starting" ? (
            <p className="absolute inset-x-0 bottom-2 text-center text-caption text-label-2">
              Starting camera…
            </p>
          ) : null}
        </div>
      ) : (
        <p className="rounded-xl bg-surface-2 px-3 py-2.5 text-caption text-label-2">
          Camera scanning isn&apos;t available here — type the barcode instead.
        </p>
      )}
      <div className="mt-2 flex items-center gap-2">
        <input
          value={manual}
          onChange={(e) => setManual(e.target.value.replace(/[^\d]/g, ""))}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              submitManual();
            }
          }}
          inputMode="numeric"
          placeholder="Barcode number"
          className="min-w-0 flex-1 rounded-lg bg-surface-2 px-3 py-2 text-body tabular-nums text-label placeholder:text-label-3 focus:outline-none"
        />
        <button
          type="button"
          onClick={submitManual}
          disabled={disabled || !/^\d{6,14}$/.test(manual.trim())}
          className="rounded-lg bg-surface-2 px-3.5 py-2 text-body font-medium text-label disabled:opacity-40"
        >
          Look up
        </button>
      </div>
    </div>
  );
}
