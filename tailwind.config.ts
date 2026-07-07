import type { Config } from "tailwindcss";

// Design tokens per spec §6: iOS-native dark palette (real system values, not
// Tailwind grays), hairline borders, and an SF-adjacent type scale.
const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./modules/**/*.{ts,tsx}",
  ],
  theme: {
    colors: {
      transparent: "transparent",
      current: "currentColor",
      black: "#000000",
      white: "#ffffff",
      bg: "var(--bg)",
      surface: {
        DEFAULT: "var(--surface)",
        2: "var(--surface-2)",
        3: "var(--surface-3)",
      },
      label: {
        DEFAULT: "var(--label)",
        2: "var(--label-2)",
        3: "var(--label-3)",
        4: "var(--label-4)",
      },
      separator: "var(--separator)",
      glow: "var(--glow)",
      blue: "var(--blue)",
      red: "var(--red)",
      module: {
        style: "var(--module-style)",
        skin: "var(--module-skin)",
        fitness: "var(--module-fitness)",
        nutrition: "var(--module-nutrition)",
      },
    },
    borderColor: ({ theme }) => ({
      ...theme("colors"),
      DEFAULT: "var(--separator)",
    }),
    fontFamily: {
      display: ["var(--font-display)", "-apple-system", "system-ui", "sans-serif"],
      sans: [
        "-apple-system",
        "BlinkMacSystemFont",
        "SF Pro Text",
        "system-ui",
        "Helvetica Neue",
        "sans-serif",
      ],
    },
    fontSize: {
      caption2: ["11px", { lineHeight: "14px", letterSpacing: "0.06em" }],
      caption: ["13px", { lineHeight: "18px" }],
      footnote: ["14px", { lineHeight: "19px" }],
      body: ["17px", { lineHeight: "23px" }],
      headline: ["17px", { lineHeight: "23px", fontWeight: "600" }],
      title3: ["20px", { lineHeight: "25px", letterSpacing: "-0.01em" }],
      title2: ["22px", { lineHeight: "28px", letterSpacing: "-0.015em" }],
      title1: ["28px", { lineHeight: "34px", letterSpacing: "-0.02em" }],
      display: ["34px", { lineHeight: "40px", letterSpacing: "-0.025em" }],
      hero: ["46px", { lineHeight: "50px", letterSpacing: "-0.03em" }],
    },
    extend: {
      borderRadius: {
        xl: "14px",
        "2xl": "20px",
        "3xl": "28px",
      },
      spacing: {
        "safe-t": "env(safe-area-inset-top)",
        "safe-b": "env(safe-area-inset-bottom)",
      },
    },
  },
  plugins: [],
};

export default config;
