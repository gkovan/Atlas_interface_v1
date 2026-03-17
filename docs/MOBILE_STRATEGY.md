# Atlas Mobile Strategy

## Current State

Atlas is a React 19 + Vite SPA with PWA already configured (`vite-plugin-pwa`, service worker, manifest, Apple meta tags), a dedicated `GymMode` component for mobile workout logging, responsive layouts, and Supabase as a cloud backend. The foundation for mobile is already partially built.

---

## Three Paths Evaluated

### Path 1: Enhanced PWA (Recommended — Start Here)

Polish the existing web app into a fully installable, offline-capable, native-feeling mobile experience.

**Why this is the right first move:**
- Zero new codebase — all 29 components, 9 utility engines, and integrations carry over
- PWA foundation already exists (manifest, service worker, Apple meta tags)
- GymMode component already targets mobile workout logging
- Atlas is data-light, logic-heavy — no camera/Bluetooth/GPS needed yet

**Work required:**

| Priority | Work Item | Effort |
|----------|-----------|--------|
| P0 | Responsive breakpoint audit across all components | Medium |
| P0 | Mobile navigation — bottom tab bar, swipe gestures, hamburger menu | Medium |
| P0 | Touch optimization (48px tap targets, swipe-to-complete, pull-to-refresh) | Medium |
| P1 | Offline-first data layer — service worker caching, sync queue | Medium-High |
| P1 | Push notifications via Web Push API | Medium |
| P1 | Muscle diagram small-screen optimization | Low |
| P2 | Install prompts (A2HS banners) | Low |
| P2 | Splash screens and app icon polish | Low |
| P2 | Performance — lazy routes, bundle optimization | Low |

**PWA limitations:**
- iOS Safari kills service workers after ~3 days inactive
- Push notifications unreliable on iOS (supported since 16.4, still janky)
- No App Store presence or discoverability
- No HealthKit / Google Fit integration
- No widgets

---

### Path 2: React Native / Expo (When PMF Is Proven)

**Trigger conditions — build this when:**
- HealthKit/Google Fit integration is needed
- App Store distribution needed for credibility
- iOS push notification reliability blocks retention
- Wearable connectivity required (Apple Watch, Whoop)

**Recommended native stack:**

| Layer | Choice | Rationale |
|-------|--------|-----------|
| Framework | Expo (SDK 52+) | Managed workflow, OTA updates, EAS Build |
| Navigation | Expo Router | File-based, mirrors existing React Router |
| UI | Tamagui or NativeWind | Performance or Tailwind familiarity |
| State | Zustand | Lightweight Context API replacement |
| Storage | expo-sqlite + Supabase | Local-first with cloud sync |
| AI | Same `/api/ai-suggest` | No backend changes needed |
| Auth | Supabase Auth | Same library works in RN |
| Charts | Victory Native | Replace web chart components |
| Animations | Reanimated 3 | 60fps gesture-driven animations |

**Code reuse:**
- `utils/` (9 engines) → 100% reusable (pure JS, no DOM)
- `data/` (exercises, presets, rules) → 100% reusable
- `lib/supabase.js` → 95% reusable (minor config)
- `api/ai-suggest.js` → 100% (stays on Vercel)
- `components/` → 0% (React DOM ≠ React Native)
- `context/` → 90% (theme tokens need adaptation)
- **Total: ~40-50% direct port**, UI is full rewrite

**Cost:** 2-4 months for feature parity (solo dev)

---

### Path 3: Capacitor Hybrid (Not Recommended)

Wraps existing web app in native shell for App Store.

**Why not for Atlas:**
- Inline styles + mixed Tailwind → feels "webview-y"
- Muscle diagram may render poorly in WebView
- Performance ceiling too low for gesture-heavy set logging
- Gets App Store presence but not App Store quality

**Only makes sense if:** App Store presence needed in < 2 weeks regardless of quality.

---

## App Store Timing

**Not yet.** Wait until:
- 50+ active weekly users on PWA
- Retention data shows repeat usage
- Users actively request an app
- A native API feature is needed (HealthKit likely trigger)

**Reasons to wait:**
- First impressions are permanent (ratings stick)
- PWA gives same validation signal without App Store baggage
- Apple review (1-3 days/update) slows rapid iteration
- Vercel deploys instantly; preserve that speed during MVP phase

---

## Risks & Downsides

### PWA Risks
- iOS Safari PWA is second-class (Apple wants you in the store)
- "Add to Home Screen" is foreign to most users — low install rate
- No App Store SEO/discoverability

### React Native Risks
- Two codebases to maintain (web + native UI layers)
- `react-muscle-highlighter` is DOM-only — needs RN equivalent (react-native-svg)
- Expo SDK version upgrades require maintenance time
- EAS Build costs at scale ($15/mo for faster builds)

### General Mobile Risks
- Mobile users expect higher polish than web (animations, haptics, gestures)
- Inline style approach fights mobile development — consider standardizing on Tailwind
- Testing matrix explodes (iOS Safari, Chrome Android, Firefox, Samsung Internet, screen sizes)

---

## Recommended Sequence

| Phase | Timeline | Deliverable |
|-------|----------|-------------|
| **Phase 1** | Weeks 1-6 | PWA polish: responsive audit, mobile nav, touch UX, offline |
| **Phase 2** | Weeks 4-8 | Beta: share PWA with 20-50 users, collect feedback |
| **Phase 3** | Weeks 6-10 | Monorepo: extract `utils/`, `data/`, shared types into packages |
| **Phase 4** | When PMF clear | Expo app: native UI, shared packages, TestFlight |
| **Phase 5** | Retention proven | App Store launch |
