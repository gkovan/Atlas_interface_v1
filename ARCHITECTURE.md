# Atlas Fitness App — Architecture

## Tech Stack
- **Frontend**: React 19 + React Router 7 + Vite 6
- **Styling**: Tailwind CSS 4 + inline design tokens (theme.js)
- **State**: React Context + localStorage + Supabase cloud sync
- **Backend**: Supabase (PostgreSQL + Auth)
- **AI**: Anthropic Claude (via api/ai-suggest.js)
- **PWA**: Vite PWA plugin (offline, installable)
- **Tests**: Vitest

---

## Architecture Diagram

```mermaid
graph TD
  subgraph Entry["Entry & Auth"]
    main["main.jsx\n(BrowserRouter)"]
    App["App.jsx\n(Routes + Providers)"]
    Auth["AuthScreen\n(Supabase email/password)"]
    Onboarding["Onboarding\n(7-step multi-path flow)"]
  end

  subgraph Session["Session Layer — useAtlasSession.js"]
    direction TB
    authState["Auth State\n(authUser, authReady)"]
    planState["Plan State\n(plan, monthData)"]
    profileState["Profile State\n(userProfile)"]
    themeState["Theme State\n(themeMode)"]
    onboardState["Onboarding State\n(onboardingDone)"]
  end

  subgraph Contexts["React Contexts"]
    ThemeCtx["ThemeContext\n(design tokens, dark/light)"]
    PlanDataCtx["PlanDataContext\n(workout logs)"]
  end

  subgraph Routes["Routes (lazy-loaded)"]
    Dashboard["/dashboard\nDashboardHome"]
    Plan["/plan\nMonthView → WeekView → DayView"]
    Builder["/builder\nBuilderLayout"]
    Progress["/history\nProgressView"]
    Profile["/profile\nProfilePage"]
    Roadmap["/roadmap\nRoadmapPlanner"]
    AIView["/insights\nAIInsights"]
  end

  subgraph EngineLayer["Engine Layer (src/utils/)"]
    planEngine["plan-engine.js\nBuild plans, shift workouts,\ntime-off, workout IDs"]
    scienceEngine["science-engine.js\nPlan quality analysis\n(sets, frequency, spacing)"]
    progressEngine["progress-engine.js\nAnalytics: PRs, trends,\ncompletion, history"]
    intelligenceEngine["intelligence-engine.js\nOrchestrates science +\nprogress → readiness score"]
    insightsEngine["insights-engine.js\nUser-facing insights:\nPRs, stalls, streaks"]
    personalizationEngine["personalization-engine.js\nProfile-based config"]
    progressionEngine["progression-engine.js\nProgressive overload logic"]
  end

  subgraph DataLayer["Data Layer (src/data/)"]
    exerciseData["exercise-data.js\n~300 exercises"]
    splitPresets["split-presets.js\nPPL, Upper/Lower,\nFull Body, Bro Split"]
    planTemplates["plan-templates.js"]
    rulesKB["rules-knowledge-base.js\nThresholds, weights,\nvolume landmarks"]
  end

  subgraph StorageLayer["Storage Layer (src/utils/storage.js)"]
    localStorage["localStorage\n(plan, logs, profile,\ntheme, monthData)"]
    cloudSync["Cloud Sync\n(8s timeout, fire-and-forget)"]
  end

  subgraph External["External Services"]
    Supabase["Supabase\n(Auth + PostgreSQL)"]
    Claude["Anthropic Claude\n(AI suggestions)"]
  end

  %% Entry flow
  main --> App
  App --> Auth
  App --> Onboarding
  App --> Session

  %% Session feeds contexts and routes
  Session --> ThemeCtx
  Session --> PlanDataCtx
  Session --> Routes

  %% Onboarding paths
  Onboarding -->|"Path A: has_plan"| Builder
  Onboarding -->|"Path B: explore"| Builder
  Onboarding -->|"Path C: skip"| Dashboard

  %% Dashboard uses engines
  Dashboard --> intelligenceEngine
  Dashboard --> insightsEngine
  Dashboard --> progressEngine

  %% Builder uses plan engine + data
  Builder --> planEngine
  Builder --> splitPresets
  Builder --> planTemplates
  Builder --> exerciseData

  %% Plan view uses plan engine
  Plan --> planEngine

  %% Progress view
  Progress --> progressEngine
  Progress --> intelligenceEngine

  %% AI Insights
  AIView --> Claude

  %% Engine dependencies
  intelligenceEngine --> scienceEngine
  intelligenceEngine --> progressEngine
  intelligenceEngine --> planEngine
  scienceEngine --> rulesKB
  intelligenceEngine --> rulesKB
  planEngine --> exerciseData
  planEngine --> splitPresets
  personalizationEngine --> rulesKB

  %% Storage
  Session --> StorageLayer
  localStorage --> cloudSync
  cloudSync --> Supabase
  Auth --> Supabase
```

---

## Onboarding Flow

```mermaid
flowchart TD
  A[Step 0: About You] --> B[Step 1: Fitness Background]
  B --> C[Step 2: Intent Fork]

  C -->|has_plan| D[Step 3A: Plan Import]
  C -->|explore| E[Step 3B: Goals]
  C -->|skip| Z[Dashboard — no plan]

  D --> Builder[Builder]
  E --> F[Step 4B: Schedule]
  F --> G[Step 5B: Smart Match]
  G --> Builder
```

---

## Data Flow

```mermaid
flowchart LR
  UserAction["User Action\n(log workout, edit plan)"]
  ComponentState["Component State"]
  useAtlasSession["useAtlasSession\n(source of truth)"]
  LS["localStorage"]
  Supabase["Supabase\n(cloud)"]

  UserAction --> ComponentState
  ComponentState --> useAtlasSession
  useAtlasSession --> LS
  LS -->|"fire-and-forget\n8s timeout"| Supabase
  Supabase -->|"pullFromCloud\non login"| useAtlasSession
```

---

## Key Architectural Decisions

- `useAtlasSession` is the single source of truth for all global state — auth, plan, profile, theme
- localStorage is the primary persistence layer; Supabase is a background sync target
- All analytics are computed client-side from raw logs — no server-side aggregation
- The engine layer is pure functions with no React dependencies, making them fully testable
- Routes are lazy-loaded with Suspense boundaries to keep initial bundle small
- Demo mode and test mode bypass auth entirely for development/testing
