import { useState, useEffect, useRef, useCallback } from "react";
import { Routes, Route, useNavigate, useLocation, Navigate } from "react-router-dom";
import { themes, ThemeContext, resolveThemeKey } from "./context/theme.js";
import { PlanDataContext } from "./context/plan-data.js";
import { buildMonthFromPlan, DEFAULT_PLAN, EMPTY_PLAN, clonePlan, ensurePlanId, applyAllTimeOff, buildPlanFromPreset, buildPlanFromTemplate } from "./utils/plan-engine.js";
import { SPLIT_PRESETS } from "./data/split-presets.js";
import { PLAN_TEMPLATES } from "./data/plan-templates.js";
import { loadPlan, savePlan, loadTheme, saveTheme, hasSavedPlan, pullFromCloud, pushToCloud, loadProfile, saveProfile, isOnboardingComplete, seedDemoData, isDemoMode, exitDemoMode, archiveCurrentLogs, loadMonthData, saveMonthData, migrateLogsToWorkoutIds, monthDataHasWorkoutIds } from "./utils/storage.js";
import { onAuthStateChange, signOut, updateUserMetadata } from "./lib/supabase.js";
import { isTestMode, getTestProfile, exitTestMode, activateOnboardingProfile, activateHistoryProfile } from "./utils/test-profiles.js";

import DashboardLayout from "./layouts/DashboardLayout.jsx";
import BuilderLayout from "./layouts/BuilderLayout.jsx";
import { MonthRoute, WeekRoute, DayRoute } from "./routes/DashboardRoutes.jsx";
// IntroScreen removed — replaced by intent fork in onboarding + empty dashboard CTA
import AuthScreen from "./components/AuthScreen.jsx";
import ProgressView from "./components/ProgressView.jsx";
import AIInsights from "./components/AIInsights.jsx";
import Onboarding from "./components/Onboarding.jsx";
import ProfilePage from "./components/ProfilePage.jsx";
import DashboardHome from "./components/DashboardHome.jsx";
import RoadmapPlanner from "./components/RoadmapPlanner.jsx";

/* ── Main App ─────────────────────────────────────────────────── */
export default function App() {
  const [authUser, setAuthUser] = useState(undefined); // undefined = loading, null = logged out, object = logged in
  const [authReady, setAuthReady] = useState(false);
  const [onboardingDone, setOnboardingDone] = useState(() => isOnboardingComplete());
  const [demoMode, setDemoMode] = useState(() => isDemoMode());
  const [testMode, setTestMode] = useState(() => getTestProfile());
  const [themeMode, setThemeMode] = useState(() => loadTheme("dark"));
  const [plan, setPlan] = useState(() => ensurePlanId(loadPlan(clonePlan(DEFAULT_PLAN))));
  const [monthData, setMonthData] = useState(() => {
    const currentPlan = ensurePlanId(loadPlan(clonePlan(DEFAULT_PLAN)));
    // Try to load persisted monthData (preserves shifts and workoutIds)
    const saved = loadMonthData();
    if (saved && saved.length > 0 && monthDataHasWorkoutIds(saved)) {
      // Verify it matches the current plan by checking date alignment
      return saved;
    }
    // First load or plan changed: build fresh with workoutIds
    const built = buildMonthFromPlan(currentPlan);
    // Migrate any existing logs from planId:dayNum to workoutId keys
    migrateLogsToWorkoutIds(built, currentPlan.planId);
    saveMonthData(built);
    return built;
  });
  const navigate = useNavigate();

  // Profile state
  const [userProfile, setUserProfile] = useState(() => loadProfile());

  // AI Insights panel
  const [showAI, setShowAI] = useState(false);

  // Listen for auth state changes
  const initialLoadDone = useRef(false);
  useEffect(() => {
    if (isDemoMode()) {
      setAuthUser({ id: "demo", email: "demo@atlas.app" });
      const freshPlan = ensurePlanId(loadPlan(clonePlan(DEFAULT_PLAN)));
      setPlan(freshPlan);
      const savedMonth = loadMonthData();
      if (savedMonth && savedMonth.length > 0 && monthDataHasWorkoutIds(savedMonth)) {
        setMonthData(savedMonth);
      } else {
        const built = buildMonthFromPlan(freshPlan);
        migrateLogsToWorkoutIds(built, freshPlan.planId);
        setMonthData(built);
      }
      setUserProfile(loadProfile());
      setAuthReady(true);
      initialLoadDone.current = true;
    }

    // Test mode: similar to demo but with test-specific user IDs
    if (isTestMode()) {
      const tp = getTestProfile();
      setTestMode(tp);
      setAuthUser({ id: `test_${tp}`, email: `${tp}@atlas.test` });
      const profile = loadProfile();
      setUserProfile(profile);
      setOnboardingDone(profile.onboardingCompleted === true);
      if (hasSavedPlan()) {
        const freshPlan = ensurePlanId(loadPlan(clonePlan(DEFAULT_PLAN)));
        setPlan(freshPlan);
        const savedMonth = loadMonthData();
        if (savedMonth && savedMonth.length > 0 && monthDataHasWorkoutIds(savedMonth)) {
          setMonthData(savedMonth);
        } else {
          const built = buildMonthFromPlan(freshPlan);
          migrateLogsToWorkoutIds(built, freshPlan.planId);
          setMonthData(built);
        }
      }
      setAuthReady(true);
      initialLoadDone.current = true;
    }

    const { data: { subscription } } = onAuthStateChange(async (event, session) => {
      if (isDemoMode() || isTestMode()) return;
      const user = session?.user ?? null;
      setAuthUser(user);

      if (user && (event === "SIGNED_IN" || event === "INITIAL_SESSION")) {
        // Only block on loading spinner for the very first load
        // Subsequent auth events (tab switch, token refresh) should NOT re-show the spinner
        const isFirstLoad = !initialLoadDone.current;
        if (isFirstLoad) {
          setAuthReady(false);
        }

        // Check onboarding flag from Supabase user metadata (survives across devices/browsers)
        const metaDone = user.user_metadata?.onboarding_completed === true;
        const localDone = isOnboardingComplete();
        setOnboardingDone(metaDone || localDone);

        // If localStorage knows onboarding is done but metadata doesn't, migrate the flag
        if (localDone && !metaDone) {
          updateUserMetadata({ onboarding_completed: true });
        }

        // Pull cloud data with a timeout so the app never gets stuck loading
        const syncWithTimeout = async () => {
          const timeout = new Promise((_, reject) =>
            setTimeout(() => reject(new Error("Cloud sync timeout")), 8000)
          );
          try {
            await Promise.race([
              (async () => {
                const cloudTheme = await pullFromCloud(user.id);
                if (cloudTheme) setThemeMode(cloudTheme);
                if (hasSavedPlan()) await pushToCloud(user.id);
              })(),
              timeout,
            ]);
          } catch (err) {
            console.warn("[atlas] cloud sync failed or timed out, continuing with local data:", err);
          }
        };

        await syncWithTimeout();

        const freshPlan = ensurePlanId(loadPlan(clonePlan(DEFAULT_PLAN)));
        setPlan(freshPlan);
        const savedMonth = loadMonthData();
        if (savedMonth && savedMonth.length > 0 && monthDataHasWorkoutIds(savedMonth)) {
          setMonthData(savedMonth);
        } else {
          const built = buildMonthFromPlan(freshPlan);
          migrateLogsToWorkoutIds(built, freshPlan.planId);
          setMonthData(built);
        }
        setUserProfile(loadProfile());

        // Re-check after cloud pull (cloud may have restored profile data)
        setOnboardingDone(metaDone || isOnboardingComplete());
        initialLoadDone.current = true;
      }

      setAuthReady(true);
    });
    return () => subscription.unsubscribe();
  }, []);

  const handleSignOut = async () => {
    if (demoMode) {
      exitDemoMode();
      setDemoMode(false);
      setAuthUser(null);
      navigate("/");
      return;
    }
    if (testMode) {
      exitTestMode();
      setTestMode(null);
      setAuthUser(null);
      setOnboardingDone(false);
      navigate("/");
      return;
    }
    await signOut();
    navigate("/");
  };

  const handleTestLogin = (profileType) => {
    if (profileType === "onboarding") {
      activateOnboardingProfile();
      setTestMode("onboarding");
      setAuthUser({ id: "test_onboarding", email: "onboarding@atlas.test" });
      setUserProfile(loadProfile());
      setOnboardingDone(false);
      setAuthReady(true);
      navigate("/onboarding");
    } else if (profileType === "history") {
      activateHistoryProfile();
      setTestMode("history");
      setAuthUser({ id: "test_history", email: "history@atlas.test" });
      const profile = loadProfile();
      setUserProfile(profile);
      setOnboardingDone(profile.onboardingCompleted === true);
      if (hasSavedPlan()) {
        const freshPlan = ensurePlanId(loadPlan(clonePlan(DEFAULT_PLAN)));
        setPlan(freshPlan);
        const savedMonth = loadMonthData();
        if (savedMonth && savedMonth.length > 0 && monthDataHasWorkoutIds(savedMonth)) {
          setMonthData(savedMonth);
        } else {
          const built = buildMonthFromPlan(freshPlan);
          migrateLogsToWorkoutIds(built, freshPlan.planId);
          setMonthData(built);
        }
      }
      setAuthReady(true);
      if (profile.onboardingCompleted) {
        navigate(hasSavedPlan() ? "/dashboard" : "/");
      } else {
        navigate("/onboarding");
      }
    }
  };

  const handleDemoMode = () => {
    const { profile, plan } = seedDemoData();
    setDemoMode(true);
    setAuthUser({ id: "demo", email: "demo@atlas.app" });
    setUserProfile(profile);
    setOnboardingDone(true);
    const freshPlan = ensurePlanId(plan);
    setPlan(freshPlan);
    const built = buildMonthFromPlan(freshPlan);
    setMonthData(built);
    setAuthReady(true);
    navigate("/dashboard");
  };

  // ── Builder state ──────────────────────────────────────────
  const [builderStep, setBuilderStep] = useState(0);
  const [builderPlan, _setBuilderPlan] = useState(() => clonePlan(DEFAULT_PLAN));

  const historyRef = useRef({ past: [], future: [] });
  const setBuilderPlan = useCallback((planOrFn) => {
    _setBuilderPlan(prev => {
      const next = typeof planOrFn === "function" ? planOrFn(prev) : planOrFn;
      historyRef.current.past.push(prev);
      if (historyRef.current.past.length > 40) historyRef.current.past.shift();
      historyRef.current.future = [];
      return next;
    });
  }, []);
  const canUndo = historyRef.current.past.length > 0;
  const canRedo = historyRef.current.future.length > 0;
  const undo = () => { if (!canUndo) return; const prev = historyRef.current.past.pop(); historyRef.current.future.push(builderPlan); _setBuilderPlan(prev); };
  const redo = () => { if (!canRedo) return; const next = historyRef.current.future.pop(); historyRef.current.past.push(builderPlan); _setBuilderPlan(next); };

  const location = useLocation();
  const isBuilder = location.pathname.startsWith("/builder");

  useEffect(() => { saveTheme(themeMode); }, [themeMode]);

  useEffect(() => { savePlan(ensurePlanId(plan)); }, [plan]);
  useEffect(() => { saveMonthData(monthData); }, [monthData]);

  // Keyboard shortcut: Ctrl/Cmd+Z = undo, Ctrl/Cmd+Shift+Z = redo (builder only)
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
  }, [isBuilder, undo, redo]);

  const t = themes[resolveThemeKey(themeMode)];
  const toggleTheme = () => setThemeMode(m => m === "dark" ? "light" : "dark");

  const startBuilder = (initialPlan, startStep) => {
    historyRef.current = { past: [], future: [] };
    _setBuilderPlan(initialPlan ? clonePlan(initialPlan) : clonePlan(EMPTY_PLAN));
    setBuilderStep(startStep || 0);
    navigate("/builder");
  };

  const activatePlan = () => {
    // Archive current workout logs before switching plans
    if (plan?.planId) {
      archiveCurrentLogs(plan.planId, plan.splitName);
    }
    const nextPlan = ensurePlanId(clonePlan(builderPlan));
    let newMonth = buildMonthFromPlan(nextPlan);
    // Apply any planned time-off ranges
    if (nextPlan.timeOffRanges && nextPlan.timeOffRanges.length > 0) {
      newMonth = applyAllTimeOff(newMonth, nextPlan.timeOffRanges);
    }
    setPlan(nextPlan);
    setMonthData(newMonth);
    navigate("/dashboard");
  };

  const editPlan = () => {
    historyRef.current = { past: [], future: [] };
    _setBuilderPlan(clonePlan(plan));
    setBuilderStep(0);
    navigate("/builder");
  };

  const cancelBuilder = () => {
    if (builderStep > 0) {
      setBuilderStep(builderStep - 1);
    } else {
      navigate("/dashboard");
    }
  };

  const canNext = builderStep === 0
    ? !!builderPlan.splitKey
    : builderStep === 1
      ? builderPlan.weekTemplate.some(d => !d.isRest)
      : builderStep === 2
        ? builderPlan.weekTemplate.some(d => !d.isRest && d.exercises && d.exercises.length > 0)
        : true;

  const handleOnboardingComplete = (profile, options = {}) => {
    saveProfile(profile);
    setUserProfile(profile);
    setOnboardingDone(true);
    // Persist flag to Supabase user metadata so it survives across devices/browsers
    // (skip for test mode — onboarding profile resets every login, history profile uses localStorage only)
    if (!testMode) {
      updateUserMetadata({ onboarding_completed: true });
    }

    const { intent, selectedPlan, importedPlan, buildFromScratch } = options;

    if (intent === "skip") {
      // Path C: go to dashboard with no plan
      navigate("/dashboard");
      return;
    }

    if (intent === "has_plan") {
      if (importedPlan) {
        // Import: open builder with imported plan at step 1 (schedule)
        startBuilder(importedPlan, 1);
      } else {
        // Build from scratch: open builder with empty plan at step 0
        startBuilder(null, 0);
      }
      return;
    }

    if (intent === "explore" && selectedPlan) {
      if (selectedPlan.type === "browse") {
        // User chose "browse all" — open builder at step 0 (plan selection)
        startBuilder(null, 0);
        return;
      }
      // Build the plan from the selected recommendation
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
          // If user has availability data and a matching or close count, pre-arrange
          if (availableDays.length > 0 && trainDays.length > 0) {
            const newWt = builtPlan.weekTemplate.map(() => ({ label: "Rest", isRest: true, exercises: [] }));
            let trainIdx = 0;
            // Place training days on available days first
            for (const day of availableDays) {
              if (trainIdx < trainDays.length) {
                newWt[day.i] = { ...trainDays[trainIdx] };
                trainIdx++;
              }
            }
            // If we haven't placed all training days, fill "maybe" days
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
        // Open builder at schedule step (step 1), skip plan selection since we have one
        startBuilder(builtPlan, 1);
      } else {
        startBuilder(null, 0);
      }
      return;
    }

    // Fallback: if user has a saved plan go to dashboard, else builder
    if (hasSavedPlan()) {
      navigate("/dashboard");
    } else {
      startBuilder(null, 0);
    }
  };

  const handleRestartOnboarding = () => {
    setOnboardingDone(false);
    if (!testMode) {
      updateUserMetadata({ onboarding_completed: false });
    }
    const resetProfile = { ...loadProfile(), onboardingCompleted: false };
    saveProfile(resetProfile);
    setUserProfile(resetProfile);
    navigate("/onboarding");
  };

  // Shared dashboard layout props
  const dashLayoutProps = {
    plan, monthData, themeMode, toggleTheme,
    onEditPlan: editPlan, onSignOut: handleSignOut,
    onAIInsights: () => setShowAI(true),
    onProfile: () => navigate("/profile"),
    onRestartOnboarding: handleRestartOnboarding,
    profile: userProfile,
  };

  // ── Loading state ──────────────────────────────────────────
  if (!authReady) {
    return (
      <ThemeContext.Provider value={t}>
        <style>{`
          @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');
          body { background: ${t.bg}; transition: background 0.2s ease; }
        `}</style>
        <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16 }}>
          <div style={{ fontSize: 24, fontWeight: 600, letterSpacing: -0.5, color: t.text, fontFamily: "'Inter', sans-serif" }}>Atlas</div>
          <div style={{ width: 24, height: 24, border: `2px solid ${t.border}`, borderTopColor: t.text, borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
        </div>
      </ThemeContext.Provider>
    );
  }

  // ── Auth screen ────────────────────────────────────────────
  if (!authUser) {
    return (
      <ThemeContext.Provider value={t}>
        <style>{`
          @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');
          body { background: ${t.bg}; transition: background 0.2s ease; }
        `}</style>
        <AuthScreen themeMode={themeMode} onToggleTheme={toggleTheme} onDemoMode={handleDemoMode} onTestLogin={handleTestLogin} />
      </ThemeContext.Provider>
    );
  }

  // ── Authenticated app ──────────────────────────────────────
  return (
    <ThemeContext.Provider value={t}>
      <PlanDataContext.Provider value={monthData}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');
        body { background: ${t.bg}; transition: background 0.2s ease; }
        ::-webkit-scrollbar-thumb { background: ${t.border}; border-radius: 3px; }
      `}</style>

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
          onboardingDone
            ? <Navigate to="/dashboard" replace />
            : <Onboarding themeMode={themeMode} onToggleTheme={toggleTheme} onComplete={handleOnboardingComplete} onStartBuilder={startBuilder} />
        } />

        <Route path="/dashboard" element={<DashboardLayout {...dashLayoutProps} />}>
          <Route index element={<DashboardHome plan={plan} monthData={monthData} onMonthDataChange={setMonthData} onStartBuilder={() => startBuilder()} />} />
        </Route>

        <Route path="/plan" element={<DashboardLayout {...dashLayoutProps} />}>
          <Route index element={<MonthRoute />} />
          <Route path="week/:weekIdx" element={<WeekRoute monthData={monthData} />} />
          <Route path="week/:weekIdx/day/:dayIdx" element={<DayRoute monthData={monthData} plan={plan} />} />
        </Route>

        <Route path="/history" element={<DashboardLayout {...dashLayoutProps} />}>
          <Route index element={<ProgressView plan={plan} monthData={monthData} />} />
        </Route>

        <Route path="/progress" element={<Navigate to="/history" replace />} />

        <Route path="/builder" element={
          <BuilderLayout
            builderPlan={builderPlan} builderStep={builderStep}
            setBuilderStep={setBuilderStep} setBuilderPlan={setBuilderPlan}
            canUndo={canUndo} canRedo={canRedo} undo={undo} redo={redo}
            canNext={canNext} onCancel={cancelBuilder} onActivate={activatePlan}
            themeMode={themeMode} toggleTheme={toggleTheme}
          />
        } />

        <Route path="/profile" element={
          <ProfilePage onBack={() => navigate("/dashboard")} />
        } />

        <Route path="/roadmap" element={
          <RoadmapPlanner onBack={() => navigate(-1)} />
        } />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </div>

      {showAI && <AIInsights plan={plan} onClose={() => setShowAI(false)} />}

      </PlanDataContext.Provider>
    </ThemeContext.Provider>
  );
}
