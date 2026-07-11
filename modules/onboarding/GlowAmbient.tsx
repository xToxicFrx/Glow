"use client";

import Image from "next/image";
import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";

// The living backdrop of the welcome intro: a Higgsfield-generated dawn-glow
// artwork (nano_banana_pro, 9:16) brought to life with the app's own motion
// system — a slow breathing glow and drifting light particles. If the remote
// artwork can't load, the CSS glow layers stand alone, so the screen never
// looks broken.
const HERO_URL =
  "https://d8j0ntlcm91z4.cloudfront.net/user_3FDSXJdcJ7wH8PWHdAJOqJ47vrF/hf_20260711_131629_0f27aec0-66d3-4235-9828-c44b9d9398ac.png";

// Ambient intro-video slot: video generation is plan-gated on Higgsfield's
// free tier, so the loop couldn't be generated yet. Drop a generated video
// URL here to upgrade the backdrop from breathing image to real footage.
const HERO_VIDEO_URL: string | null = null;

// Fixed positions/timings (no randomness) so server and client render match.
const PARTICLES = [
  { left: "14%", size: 3, delay: 0, duration: 10 },
  { left: "30%", size: 2, delay: 3.2, duration: 12 },
  { left: "48%", size: 2.5, delay: 1.4, duration: 9 },
  { left: "63%", size: 2, delay: 5.1, duration: 13 },
  { left: "78%", size: 3, delay: 2.3, duration: 11 },
  { left: "90%", size: 2, delay: 6.4, duration: 10 },
] as const;

export function GlowAmbient() {
  const [artworkFailed, setArtworkFailed] = useState(false);
  const reduced = useReducedMotion();

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {artworkFailed ? null : HERO_VIDEO_URL ? (
        <video
          src={HERO_VIDEO_URL}
          poster={HERO_URL}
          autoPlay
          muted
          loop
          playsInline
          onError={() => setArtworkFailed(true)}
          className="absolute inset-0 size-full object-cover opacity-60"
        />
      ) : (
        <Image
          src={HERO_URL}
          alt=""
          fill
          priority
          sizes="480px"
          onError={() => setArtworkFailed(true)}
          className="object-cover opacity-60"
        />
      )}

      {/* Breathing glow — doubles as the standalone fallback artwork. */}
      <motion.div
        className="absolute -bottom-44 left-1/2 h-[440px] w-[560px] -translate-x-1/2 rounded-full"
        style={{
          background:
            "radial-gradient(closest-side, rgba(255,214,10,0.30), rgba(255,214,10,0.08) 55%, transparent 78%)",
          filter: "blur(42px)",
        }}
        animate={reduced ? undefined : { opacity: [0.55, 1, 0.55], scale: [1, 1.07, 1] }}
        transition={{ duration: 5.5, repeat: Infinity, ease: "easeInOut" }}
      />

      {reduced
        ? null
        : PARTICLES.map((p) => (
            <motion.span
              key={p.left}
              className="absolute bottom-[-10px] rounded-full bg-glow"
              style={{ left: p.left, width: p.size, height: p.size }}
              initial={{ y: 0, opacity: 0 }}
              animate={{ y: -440, opacity: [0, 0.55, 0] }}
              transition={{
                duration: p.duration,
                delay: p.delay,
                repeat: Infinity,
                ease: "linear",
              }}
            />
          ))}

      {/* Readability scrim: keeps the header and CTA on solid contrast. */}
      <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/25 to-black/80" />
    </div>
  );
}
