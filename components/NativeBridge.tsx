"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";

// Configures the Capacitor native shell: dark status bar, splash dismissal,
// and Android hardware-back handling. A no-op on the web (guarded by
// isNativePlatform), so it's safe to mount unconditionally in the layout.
// Plugins are imported dynamically so the web bundle never pulls native code.

const TAB_ROOTS = ["/today", "/style", "/skin", "/fitness", "/nutrition"];

export function NativeBridge() {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    let cleanup: (() => void) | undefined;

    (async () => {
      const { Capacitor } = await import("@capacitor/core");
      if (!Capacitor.isNativePlatform()) return;

      const [{ StatusBar, Style }, { SplashScreen }, { App }] =
        await Promise.all([
          import("@capacitor/status-bar"),
          import("@capacitor/splash-screen"),
          import("@capacitor/app"),
        ]);

      // Dark iOS/Android chrome to match the app's single dark theme.
      await StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
      if (Capacitor.getPlatform() === "android") {
        await StatusBar.setBackgroundColor({ color: "#000000" }).catch(() => {});
      }
      await SplashScreen.hide().catch(() => {});

      // Hardware back: leave a tab root → exit the app; otherwise go back.
      const handle = await App.addListener("backButton", ({ canGoBack }) => {
        if (canGoBack && !TAB_ROOTS.includes(window.location.pathname)) {
          router.back();
        } else {
          void App.exitApp();
        }
      });
      cleanup = () => {
        void handle.remove();
      };
    })().catch(() => {
      // Native APIs unavailable — nothing to configure.
    });

    return () => cleanup?.();
  }, [router, pathname]);

  return null;
}
