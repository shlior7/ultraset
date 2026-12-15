# Paradev Mobile App

## Project Structure

Guidelines for organizing the Paradev mobile app mostly follow repo's patterns,
with some caveats:

### Keep in app/
1. Any routing related logic i.e. redirects, route guards, etc.

### Move to screens/
1. Any React component logic like providers, hooks, rendering screens etc.
2. Mirror `app/` directory structure exactly, and then import the component in the matching app/ directory

## Examples

### Route with UI (Re-export Pattern)
```tsx
// app/(authenticated)/demo.tsx
import { DemoScreen } from "@/screens/(authenticated)/demo";
export default DemoScreen

// screens/(authenticated)/demo/DemoScreen.tsx
export function DemoScreen() {
  return <ScrollView>...</ScrollView>;
}

// screens/(authenticated)/demo/index.ts
export { DemoScreen } from "./DemoScreen";
```

### Redirect-Only Route (Stays in app/)
```tsx
// app/index.tsx
import { Redirect } from "expo-router";
import { useSession } from "@/lib/auth/client";

export default function Index() {
  const { data: session } = useSession();
  if (!session) return <Redirect href="/(auth)/sign-in" />;
  return <Redirect href="/(authenticated)" />;
}
```

### Navigation Layout (Stays in app/)
```tsx
// app/(authenticated)/_layout.tsx
import { Stack } from "expo-router";
import { PromptInputProvider } from "@/components/ai-elements/prompt-input";

export default function AuthenticatedLayout() {
  return (
    <PromptInputProvider>
      <Stack screenOptions={{ headerShown: false }} />
    </PromptInputProvider>
  );
}
```

### Key Principle

**Separation of concerns**: `app/` owns routing/navigation, `screens/` owns UI/business logic.

## Conventions

- **Native on every platform, React Native as the fallback.** iOS ships; Android and web build
  from the same code. Every platform-specific API sits behind a typed contract, picked by Metro's
  platform extensions, never by `Platform.OS` checks in screens. For each piece, use the first
  of these that fits:
  1. An `@expo/ui` universal component (`@expo/ui`) or community drop-in (`@expo/ui/community/menu`,
     `/bottom-sheet`, `/picker` ...): SwiftUI on iOS, Jetpack Compose on Android, DOM on web, one
     import. Example: `ShareAccess/components/ValueMenu/ValueMenu.android.tsx` uses `MenuView`.
  2. Per-platform files behind one contract:
     - `X.types.ts` is the contract: props, handle and function types, with no SF Symbol names or
       other platform words in what callers pass. Screens import only the folder's `index.ts`.
     - `X.ios.tsx`: an Expo module in `modules/<name>/ios`, `@expo/ui/swift-ui`, or an iOS-only
       Expo package. It is the only file that may import those.
     - `X.android.tsx`: `@expo/ui/jetpack-compose` or a module's `android/` code. For a module that
       has both, add `"android"` to `expo-module.config.json` and name the binding `X.native.tsx`.
     - `X.web.tsx`: where the browser has a better control than plain RN (a file input, CSS
       `backdrop-filter`, the browser's WebRTC or session cookie).
  3. `X.tsx`, the React Native fallback. Web, `bun test` and any platform without its own file
     resolve it, so it must work: never a no-op behind something the user taps. A capability that
     does not exist there (Live Activities, native sign-in) may be a no-op.
  Every implementation annotates its exports with the contract type, so `tsc` checks each file
  against the same shape. Examples: `modules/composer/src` (SwiftUI on iOS, RN composer as `.tsx`),
  `modules/attachments-sheet` (native sheet, Compose sheet, browser file chooser),
  `modules/alert-prompt`, `sign-in/utils/signInWithGoogle` (`.android.ts` on
  `modules/google-credential`, browser flow everywhere else).
- **Bottom sheets are expo-router `formSheet` routes** — `...sheetHeaderOptions` gives the native
  title and ✕ on iOS and a JS drag handle and title on Android, where a form sheet draws no native
  bar (so `Stack.SearchBar` and SF Symbol `Stack.Toolbar` buttons do not show there). The body is
  RN + uniwind (never `@expo/ui` SwiftUI content, which can't be themed to match ours), and the
  list stays the screen's only layout child or it cold-mounts at zero height. Copy
  `PullRequestsSheet` and its route entry.
- **Hermes ships a partial `Intl`.** `lib/intl-polyfills` lists what is missing and what is
  polyfilled. A `@superset/i18n/format` helper that reaches for an API outside that list throws, and
  no mobile screen has an error boundary, so the throw takes the screen down. Add the polyfill, its
  per-locale data, and a case in the polyfill test. Android's Hermes also lacks `zh-CN`/`zh-TW` in
  `NumberFormat`/`DateTimeFormat` and formats them as `en-US`; `scriptSubtagFallback.android.ts`
  passes the script-qualified tag instead.
- **Pending and failed are not answers.** A query with no data yet has not said "offline" or
  "empty". Keep loading while it is pending and say you could not check when it failed; Home once
  painted "is offline" on every cold start because presence defaulted to `false`.
- **Ultraset ships only the web export.** `bun run build:web` writes it, and the `deploy/gcp` web
  image copies it into `apps/web/public/agents`, so `ultraset-web` serves `/agents` itself. Nothing here
  builds or releases the iOS or Android app.
- **Iterating on a native module?** Build its own pod scheme (`-scheme Composer`), not the app —
  the difference between ~6s and minutes.
