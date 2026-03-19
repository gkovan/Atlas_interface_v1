import { Suspense, lazy, useMemo, useState, useEffect, useRef } from "react";
import { Routes, Route, useNavigate, useLocation, Navigate } from "react-router-dom";
import { themes, ThemeContext, resolveThemeKey } from "./context/theme.js";
import { PlanDataContext } from "./context/plan-data.js";
import { applyAllTimeOff, clonePlan, EMPTY_PLAN, buildPlanFromPreset, buildPlanFromTemplate } from "./utils/plan-engine.js";
import { hasSavedPlan } from "./utils/storage.js";
import { SPLIT_PRESETS } from "./data/split-presets.js";
import { PLAN_TEMPLATES } from "./data/plan-templates.js";

import { MonthRoute, WeekRoute, DayRoute } from "./routes/DashboardRoutes.jsx";
import AuthScreen from "./components/AuthScreen.jsx";
import { useBuilderState } from "./hooks/useBuilderState.js";
import { useAtlasSession } from "./hooks/useAtlasSession.js";

const DashboardLayout = lazy(() => import("./layouts/DashboardLayout.jsx"));
const BuilderLayout = lazy(() => import("./layouts/BuilderLayout.jsx"));
const ProgressView = lazy(() => import("./components/ProgressView.jsx"));
const AIInsights = lazy(() => import("./components/AIInsights.jsx"));
const Onboarding = lazy(() => import("./components/Onboarding.jsx"));
const ProfilePage = lazy(() => import("./components/ProfilePage.jsx"));
const DashboardHome = lazy(() => import("./components/DashboardHome.jsx"));
const RoadmapPlanner = lazy(() => import("./components/RoadmapPlanner.jsx"));

function FullScreenFallback({ theme, label = "Loading Atlas..." }) {
  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16 }}>
      <div style={{ fontSize: 24, fontWeight: 600, letterSpacing: -0.5, color: theme.text, fontFamily: "'Inter', sans-serif" }}>Atlas</div>
      <div style={{ width: 24, height: 24, border: `2px solid ${theme.border}`, borderTopColor: theme.text, borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
      <div style={{ fontSize: 12, color: theme.textDim }}>{label}</div>
    </div>
  );
}

function InlineRouteFallback({ theme }) {
  return (
    <div style={{ minHeight: 240, display: "flex", alignItems: "center", justifyContent: "center", color: theme.textDim, fontSize: 13 }}>
      Loading view...
    </div>
  );
}

function ThemedFrame({ theme, children }) {
  return (
    <ThemeContext.Provider value={theme}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');
        body { background: ${theme.bg}; transition: background 0.2s ease; }
        ::-webkit-scrollbar-thumb { background: ${theme.border}; border-radius: 3px; }
      `}</style>
      {children}
    </ThemeContext.Provider>
  );
}

function LazyRoute({ fallback, children }) {
  return <Suspense fallback={fallback}>{children}</Suspense>;
}

export default function App() {
  const navigate = useNavigate();
  const location = useLocation();
  const [showAI, setShowAI] = useState(false);
  const isBuilder = location.pathname.startsWith("/builder");

  const {
    authUser,
    authReady,
    onboardingDone,
    demoMode,
    testMode,
    themeMode,
    toggleTheme,
    plan,
    monthData,
    setMonthData,
    userProfile,
    handleSignOut,
    handleTestLogin,
    handleDemoMode,
    handleOnboardingComplete: baseHandleOnboardingComplete,
    handleRestartOnboarding,
    activateBuilderPlan,
  } = useAtlasSession({ navigate });

  const {
    builderStep,
    setBuilderStep,
    builderPlan,
    setBuilderPlan,
    canUndo,
    canRedo,
    undo,
    redo,
    canNext,
    resetBuilder,
  } = useBuilderState();

  // Suppress the /onboarding route guard during the transition render.
  // When navigate() and setOnboardingDone(true) are batched together,
  // React may still evaluate routes at /onboarding, causing the guard
  // (<Navigate to="/dashboard" replace />) to override the intended navigation.
  const isLeavingOnboardingRef = useRef(false);
  useEffect(() => {
    if (isLeavingOnboardingRef.current) {
      isLeavingOnboardingRef.current = false;
    }
  });

  useEffect(() => {
    if (!isBuilder) return;
    const handler = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "z") {
        e.preventDefault();
        if (e.shiftKey) redo(); else undo();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [isBuilder, redo, undo]);

  const t = themes[resolveThemeKey(themeMode)];

  const startBuilder = (initialPlan, startStep) => {
    resetBuilder(initialPlan ? clonePlan(initialPlan) : clonePlan(EMPTY_PLAN), startStep || 0);
    navigate("/builder");
  };

  const editPlan = () => {
    resetBuilder(clonePlan(plan));
    navigate("/builder");
  };

  const cancelBuilder = () => {
    if (builderStep > 0) {
      setBuilderStep(builderStep - 1);
      return;
    }
    navigate("/dashboard");
  };

  const activatePlan = () => activateBuilderPlan(builderPlan, applyAllTimeOff);

  // Wrap the hook's onboarding handler with intent-based routing.
  // Navigate FIRST to avoid the route guard race: setOnboardingDone(true) in
  // the base handler triggers a re-render where the /onboarding route guard
  // would redirect to /dashboard via <Navigate replace /> before our intent
  // navigation fires.
  const handleOnboardingComplete = (profile, options = {}) => {
    const { intent, selectedPlan, importedPlan } = options;

    // Suppress the /onboarding route guard for this render batch
    isLeavingOnboardingRef.current = true;

    if (intent === "skip") {
      navigate("/dashboard");
    } else if (intent === "has_plan") {
      if (importedPlan) {
        startBuilder(importedPlan, 1);
      } else {
        startBuilder(null, 0);
      }
    } else if (intent === "explore" && selectedPlan) {
      if (selectedPlan.type === "browse") {
        startBuilder(null, 0);
      } else {
        let builtPlan;
        if (selectedPlan.type === "template") {
          const tmpl = PLAN_TEMPLATES.find(t => t.key === selectedPlan.key);
          builtPlan = tmpl ? buildPlanFromTemplate(tmpl) : null;
        } else {
          builtPlan = buildPlanFromPreset(selectedPlan.key);
        }

        if (builtPlan) {
          // Pre-fill schedule from day availability
          if (profile.dayAvailability) {
            const WEEKDAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
            const trainDays = builtPlan.weekTemplate.filter(d => !d.isRest);
            const availableDays = WEEKDAY_KEYS
              .map((key, i) => ({ key, i, avail: profile.dayAvailability[key] }))
              .filter(d => d.avail === "available");
            if (availableDays.length > 0 && trainDays.length > 0) {
              const newWt = builtPlan.weekTemplate.map(() => ({ label: "Rest", isRest: true, exercises: [] }));
              let trainIdx = 0;
              for (const day of availableDays) {
                if (trainIdx < trainDays.length) {
                  newWt[day.i] = { ...trainDays[trainIdx] };
                  trainIdx++;
                }
              }
              if (trainIdx < trainDays.length) {
                const maybeDays = WEEKDAY_KEYS
                  .map((key, i) => ({ key, i, avail: profile.dayAvailability[key] }))
                  .filter(d => d.avail === "maybe" && newWt[d.i].isRest);
                for (const day of maybeDays) {
                  if (trainIdx < trainDays.length) {
                    newWt[day.i] = { ...trainDays[trainIdx] };
                    trainIdx++;
                  }
                }
              }
              builtPlan.weekTemplate = newWt;
            }
          }
          startBuilder(builtPlan, 1);
        } else {
          startBuilder(null, 0);
        }
      }
    } else {
      // Fallback
      navigate(hasSavedPlan() ? "/dashboard" : "/builder");
    }

    // Now persist profile and set onboardingDone — the navigate above already
    // changed the location so the /onboarding route guard won't interfere
    baseHandleOnboardingComplete(profile);
  };

  const dashLayoutProps = useMemo(() => ({
    plan,
    monthData,
    themeMode,
    toggleTheme,
    onEditPlan: editPlan,
    onSignOut: handleSignOut,
    onAIInsights: () => setShowAI(true),
    onProfile: () => navigate("/profile"),
    onRestartOnboarding: handleRestartOnboarding,
    profile: userProfile,
  }), [handleRestartOnboarding, handleSignOut, monthData, navigate, plan, themeMode, toggleTheme, userProfile]);

  if (!authReady) {
    return (
      <ThemedFrame theme={t}>
        <FullScreenFallback theme={t} label="Initializing your training OS..." />
      </ThemedFrame>
    );
  }

  if (!authUser) {
    return (
      <ThemedFrame theme={t}>
        <AuthScreen themeMode={themeMode} onToggleTheme={toggleTheme} onDemoMode={handleDemoMode} onTestLogin={handleTestLogin} />
      </ThemedFrame>
    );
  }

  return (
    <ThemedFrame theme={t}>
      <PlanDataContext.Provider value={monthData}>
        {(demoMode || testMode) && (
          <div style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            zIndex: 9999,
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            gap: 12,
            padding: "10px 16px",
            background: testMode ? "rgba(139,92,246,0.15)" : t.surface2,
            borderBottom: `1px solid ${testMode ? "rgba(139,92,246,0.3)" : t.border}`,
          }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: testMode ? "#A78BFA" : t.text }}>
              {demoMode ? "Demo Mode" : `Test: ${testMode}`}
            </span>
            <span style={{ fontSize: 12, color: t.textMuted }}>
              {demoMode ? "Exploring with sample data" : testMode === "onboarding" ? "Always starts at onboarding" : "4-month PPL history loaded"}
            </span>
            <button
              onClick={handleSignOut}
              style={{
                fontSize: 12,
                padding: "4px 12px",
                borderRadius: 6,
                border: `1px solid ${testMode ? "rgba(139,92,246,0.3)" : t.border}`,
                background: "transparent",
                color: t.textMuted,
                cursor: "pointer",
                fontWeight: 500,
              }}
            >
              {demoMode ? "Exit Demo" : "Exit Test"}
            </button>
          </div>
        )}

        <div style={(demoMode || testMode) ? { paddingTop: 40 } : undefined}>
          <Routes>
            <Route path="/" element={
              !onboardingDone
                ? <Navigate to="/onboarding" replace />
                : <Navigate to="/dashboard" replace />
            } />

            <Route path="/onboarding" element={
              onboardingDone && !isLeavingOnboardingRef.current
                ? <Navigate to="/dashboard" replace />
                : (
                  <LazyRoute fallback={<FullScreenFallback theme={t} label="Loading onboarding..." />}>
                    <Onboarding themeMode={themeMode} onToggleTheme={toggleTheme} onComplete={handleOnboardingComplete} onStartBuilder={startBuilder} />
                  </LazyRoute>
                )
            } />

            <Route path="/dashboard" element={
              <LazyRoute fallback={<FullScreenFallback theme={t} label="Loading dashboard..." />}>
                <DashboardLayout {...dashLayoutProps} />
              </LazyRoute>
            }>
              <Route index element={
                <LazyRoute fallback={<InlineRouteFallback theme={t} />}>
                  <DashboardHome plan={plan} monthData={monthData} onMonthDataChange={setMonthData} onStartBuilder={() => startBuilder()} />
                </LazyRoute>
              } />
            </Route>

            <Route path="/plan" element={
              <LazyRoute fallback={<FullScreenFallback theme={t} label="Loading plan..." />}>
                <DashboardLayout {...dashLayoutProps} />
              </LazyRoute>
            }>
              <Route index element={<MonthRoute />} />
              <Route path="week/:weekIdx" element={<WeekRoute monthData={monthData} />} />
              <Route path="week/:weekIdx/day/:dayIdx" element={<DayRoute monthData={monthData} plan={plan} />} />
            </Route>

            <Route path="/history" element={
              <LazyRoute fallback={<FullScreenFallback theme={t} label="Loading history..." />}>
                <DashboardLayout {...dashLayoutProps} />
              </LazyRoute>
            }>
              <Route index element={
                <LazyRoute fallback={<InlineRouteFallback theme={t} />}>
                  <ProgressView plan={plan} monthData={monthData} />
                </LazyRoute>
              } />
            </Route>

            <Route path="/progress" element={<Navigate to="/history" replace />} />

            <Route path="/builder" element={
              <LazyRoute fallback={<FullScreenFallback theme={t} label="Loading builder..." />}>
                <BuilderLayout
                  builderPlan={builderPlan}
                  builderStep={builderStep}
                  setBuilderStep={setBuilderStep}
                  setBuilderPlan={setBuilderPlan}
                  canUndo={canUndo}
                  canRedo={canRedo}
                  undo={undo}
                  redo={redo}
                  canNext={canNext}
                  onCancel={cancelBuilder}
                  onActivate={activatePlan}
                  themeMode={themeMode}
                  toggleTheme={toggleTheme}
                />
              </LazyRoute>
            } />

            <Route path="/profile" element={
              <LazyRoute fallback={<FullScreenFallback theme={t} label="Loading profile..." />}>
                <ProfilePage onBack={() => navigate("/dashboard")} />
              </LazyRoute>
            } />

            <Route path="/roadmap" element={
              <LazyRoute fallback={<FullScreenFallback theme={t} label="Loading roadmap..." />}>
                <RoadmapPlanner onBack={() => navigate(-1)} />
              </LazyRoute>
            } />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>

        {showAI && (
          <LazyRoute fallback={<FullScreenFallback theme={t} label="Loading AI insights..." />}>
            <AIInsights plan={plan} onClose={() => setShowAI(false)} />
          </LazyRoute>
        )}
      </PlanDataContext.Provider>
    </ThemedFrame>
  );
}
