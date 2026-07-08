# Building the iOS & Android apps (phase 5)

Glow's native apps are thin Capacitor shells that load the **deployed web
app** (docs/PROPOSAL.md §4.1, decision 1). This keeps the full React Server
Component / server-action architecture working — the phone is a native
window onto the same Vercel deployment, with native plugins (Haptics,
StatusBar, SplashScreen, hardware back) bridged in.

Trade-off, by design: the app needs a network connection to open. That was
the accepted call for a personal v1; an offline-first build would mean
static export + fully client-side Supabase.

## Prerequisites

- The web app deployed to a public URL (e.g. `https://glow.vercel.app`)
- **iOS:** macOS + Xcode + CocoaPods (`sudo gem install cocoapods`)
- **Android:** Android Studio (SDK + an emulator or a device)

## One-time setup

```bash
npm install

# Point the shell at your deployed app (must be https, not localhost):
export GLOW_APP_URL="https://your-app.vercel.app"

# Generate the native projects (creates ./ios and ./android — gitignored):
npm run cap:add:ios
npm run cap:add:android
```

`capacitor.config.ts` reads `GLOW_APP_URL` at sync time. Without it the shell
loads the bundled `public/index.html` placeholder instead of your app.

## Each time you change config or the URL

```bash
export GLOW_APP_URL="https://your-app.vercel.app"
npm run cap:sync          # copies config + plugins into the native projects
```

You do **not** need to rebuild/redeploy the native binary when the web app
changes — because it loads the live URL, a new Vercel deploy is picked up on
next launch. You only re-sync when Capacitor config, plugins, or the URL
change.

## Run / build

```bash
npm run cap:open:ios      # opens Xcode → pick a device → Run (▶)
npm run cap:open:android  # opens Android Studio → Run
```

For a TestFlight build (spec §13): in Xcode set your Team + a unique bundle
id under Signing & Capabilities, then Product → Archive → Distribute.

## What's already wired

- **Haptics** (`lib/haptics.ts`): light tap on every checklist toggle,
  success notification when all four modules complete. No-ops on web.
- **StatusBar / SplashScreen / hardware back** (`components/NativeBridge.tsx`):
  dark status bar, splash dismissed on load, Android back button navigates or
  exits from a tab root. All guarded by `isNativePlatform()`.
- **Safe areas**: `env(safe-area-inset-*)` throughout; `viewport-fit=cover`
  and `contentInset: "never"` let the app render under the notch/home
  indicator correctly.
- **App icon & splash**: source mark in `app/icon.svg`; regenerate native
  icon sets with `@capacitor/assets` if you want to replace the defaults.

## Camera note

"Fit of the day" uses a standard `<input type="file" accept="image/*"
capture="environment">`, which opens the native camera inside the Capacitor
WebView on both platforms — no extra plugin needed. Add `NSCameraUsageDescription`
to the iOS `Info.plist` (Xcode prompts for this on first camera use).
