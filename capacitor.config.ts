import type { CapacitorConfig } from "@capacitor/cli";

// Phase 5: the native shell loads the deployed Vercel URL so the full
// RSC/server-action architecture keeps working inside Capacitor (see
// docs/PROPOSAL.md §4.1). Until then this config only reserves the app id.
const config: CapacitorConfig = {
  appId: "app.glow.daily",
  appName: "Glow",
  webDir: "public",
  // server: { url: "https://<production-url>", cleartext: false },
  ios: {
    contentInset: "never",
    backgroundColor: "#000000",
  },
  android: {
    backgroundColor: "#000000",
  },
};

export default config;
