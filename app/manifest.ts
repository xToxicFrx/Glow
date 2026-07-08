import type { MetadataRoute } from "next";

// Installable from the browser ("Add to Home Screen") ahead of the phase-5
// Capacitor build: standalone display, black chrome, straight into Today.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Glow",
    short_name: "Glow",
    description:
      "A private daily companion for style, skin, fitness and nutrition habits.",
    start_url: "/today",
    display: "standalone",
    background_color: "#000000",
    theme_color: "#000000",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
