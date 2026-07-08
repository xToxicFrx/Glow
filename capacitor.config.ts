import type { CapacitorConfig } from "@capacitor/cli";

// The native shell loads the deployed web app so the full RSC / server-action
// architecture keeps working inside Capacitor (docs/PROPOSAL.md §4.1 decision 1).
// Set GLOW_APP_URL to your Vercel URL before `npx cap sync`; without it the
// build falls back to the bundled `public/` shell (a "set your URL" notice).
const serverUrl = process.env.GLOW_APP_URL?.trim();

const config: CapacitorConfig = {
  appId: "app.glow.daily",
  appName: "Glow",
  webDir: "public",
  ...(serverUrl
    ? { server: { url: serverUrl, cleartext: false } }
    : {}),
  backgroundColor: "#000000",
  ios: {
    contentInset: "never",
    backgroundColor: "#000000",
    // Let CSS env(safe-area-inset-*) own the notch/home-indicator spacing.
    limitsNavigationsToAppBoundDomains: false,
  },
  android: {
    backgroundColor: "#000000",
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 600,
      backgroundColor: "#000000",
      showSpinner: false,
      androidScaleType: "CENTER_CROP",
    },
    Keyboard: {
      resize: "native",
    },
  },
};

export default config;
