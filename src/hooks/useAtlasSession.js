import { useState, useEffect, useRef, useCallback } from "react";
import { buildMonthFromPlan, DEFAULT_PLAN, clonePlan, ensurePlanId } from "../utils/plan-engine.js";
import {
  loadPlan,
  savePlan,
  loadTheme,
  saveTheme,
  hasSavedPlan,
  pullFromCloud,
  pushToCloud,
  loadProfile,
  saveProfile,
  isOnboardingComplete,
  seedDemoData,
  isDemoMode,
  exitDemoMode,
  archiveCurrentLogs,
  loadMonthData,
  saveMonthData,
  migrateLogsToWorkoutIds,
  monthDataHasWorkoutIds,
} from "../utils/storage.js";
import { onAuthStateChange, signOut, updateUserMetadata } from "../lib/supabase.js";
import {
  isTestMode,
  getTestProfile,
  exitTestMode,
  activateOnboardingProfile,
  activateHistoryProfile,
} from "../utils/test-profiles.js";

function hydratePlanState() {
  const freshPlan = ensurePlanId(loadPlan(clonePlan(DEFAULT_PLAN)));
  const savedMonth = loadMonthData();
  if (savedMonth && savedMonth.length > 0 && monthDataHasWorkoutIds(savedMonth)) {
    return { plan: freshPlan, monthData: savedMonth };
  }

  const built = buildMonthFromPlan(freshPlan);
  migrateLogsToWorkoutIds(built, freshPlan.planId);
  return { plan: freshPlan, monthData: built };
}

export function useAtlasSession({ navigate }) {
  const [authUser, setAuthUser] = useState(undefined);
  const [authReady, setAuthReady] = useState(false);
  const [onboardingDone, setOnboardingDone] = useState(() => isOnboardingComplete());
  const [demoMode, setDemoMode] = useState(() => isDemoMode());
  const [testMode, setTestMode] = useState(() => getTestProfile());
  const [themeMode, setThemeMode] = useState(() => loadTheme("dark"));
  const [plan, setPlan] = useState(() => ensurePlanId(loadPlan(clonePlan(DEFAULT_PLAN))));
  const [monthData, setMonthData] = useState(() => {
    const { monthData: hydratedMonthData } = hydratePlanState();
    saveMonthData(hydratedMonthData);
    return hydratedMonthData;
  });
  const [userProfile, setUserProfile] = useState(() => loadProfile());
  const initialLoadDone = useRef(false);

  const applyHydratedPlanState = useCallback(() => {
    const { plan: nextPlan, monthData: nextMonthData } = hydratePlanState();
    setPlan(nextPlan);
    setMonthData(nextMonthData);
    return { plan: nextPlan, monthData: nextMonthData };
  }, []);

  useEffect(() => {
    if (isDemoMode()) {
      setAuthUser({ id: "demo", email: "demo@atlas.app" });
      applyHydratedPlanState();
      setUserProfile(loadProfile());
      setAuthReady(true);
      initialLoadDone.current = true;
    }

    if (isTestMode()) {
      const tp = getTestProfile();
      setTestMode(tp);
      setAuthUser({ id: `test_${tp}`, email: `${tp}@atlas.test` });
      const profile = loadProfile();
      setUserProfile(profile);
      setOnboardingDone(profile.onboardingCompleted === true);
      if (hasSavedPlan()) applyHydratedPlanState();
      setAuthReady(true);
      initialLoadDone.current = true;
    }

    const { data: { subscription } } = onAuthStateChange(async (event, session) => {
      if (isDemoMode() || isTestMode()) return;
      const user = session?.user ?? null;
      setAuthUser(user);

      if (user && (event === "SIGNED_IN" || event === "INITIAL_SESSION")) {
        const isFirstLoad = !initialLoadDone.current;
        if (isFirstLoad) setAuthReady(false);

        const metaDone = user.user_metadata?.onboarding_completed === true;
        const localDone = isOnboardingComplete();
        setOnboardingDone(metaDone || localDone);

        if (localDone && !metaDone) {
          updateUserMetadata({ onboarding_completed: true });
        }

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
        applyHydratedPlanState();
        setUserProfile(loadProfile());
        setOnboardingDone(metaDone || isOnboardingComplete());
        initialLoadDone.current = true;
      }

      setAuthReady(true);
    });

    return () => subscription.unsubscribe();
  }, [applyHydratedPlanState]);

  useEffect(() => { saveTheme(themeMode); }, [themeMode]);
  useEffect(() => { savePlan(ensurePlanId(plan)); }, [plan]);
  useEffect(() => { saveMonthData(monthData); }, [monthData]);

  const toggleTheme = useCallback(() => {
    setThemeMode(mode => mode === "dark" ? "light" : "dark");
  }, []);

  const handleSignOut = useCallback(async () => {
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
  }, [demoMode, navigate, testMode]);

  const handleTestLogin = useCallback((profileType) => {
    if (profileType === "onboarding") {
      activateOnboardingProfile();
      setTestMode("onboarding");
      setAuthUser({ id: "test_onboarding", email: "onboarding@atlas.test" });
      setUserProfile(loadProfile());
      setOnboardingDone(false);
      setAuthReady(true);
      navigate("/onboarding");
      return;
    }

    if (profileType === "history") {
      activateHistoryProfile();
      setTestMode("history");
      setAuthUser({ id: "test_history", email: "history@atlas.test" });
      const profile = loadProfile();
      setUserProfile(profile);
      setOnboardingDone(profile.onboardingCompleted === true);
      if (hasSavedPlan()) applyHydratedPlanState();
      setAuthReady(true);
      navigate(profile.onboardingCompleted ? (hasSavedPlan() ? "/dashboard" : "/") : "/onboarding");
    }
  }, [applyHydratedPlanState, navigate]);

  const handleDemoMode = useCallback(() => {
    const { profile, plan: demoPlan } = seedDemoData();
    setDemoMode(true);
    setAuthUser({ id: "demo", email: "demo@atlas.app" });
    setUserProfile(profile);
    setOnboardingDone(true);
    const freshPlan = ensurePlanId(demoPlan);
    setPlan(freshPlan);
    setMonthData(buildMonthFromPlan(freshPlan));
    setAuthReady(true);
    navigate("/dashboard");
  }, [navigate]);

  const handleOnboardingComplete = useCallback((profile) => {
    saveProfile(profile);
    setUserProfile(profile);
    setOnboardingDone(true);
    if (!testMode) {
      updateUserMetadata({ onboarding_completed: true });
    }
    // Navigation is handled by App.jsx wrapper which does intent-based routing
  }, [testMode]);

  const handleRestartOnboarding = useCallback(() => {
    setOnboardingDone(false);
    if (!testMode) {
      updateUserMetadata({ onboarding_completed: false });
    }
    const resetProfile = { ...loadProfile(), onboardingCompleted: false };
    saveProfile(resetProfile);
    setUserProfile(resetProfile);
    navigate("/onboarding");
  }, [navigate, testMode]);

  const activateBuilderPlan = useCallback((builderPlan, applyAllTimeOff) => {
    if (plan?.planId) {
      archiveCurrentLogs(plan.planId, plan.splitName);
    }
    const nextPlan = ensurePlanId(clonePlan(builderPlan));
    let newMonth = buildMonthFromPlan(nextPlan);
    if (nextPlan.timeOffRanges && nextPlan.timeOffRanges.length > 0) {
      newMonth = applyAllTimeOff(newMonth, nextPlan.timeOffRanges);
    }
    setPlan(nextPlan);
    setMonthData(newMonth);
    navigate("/dashboard");
  }, [navigate, plan]);

  return {
    authUser,
    authReady,
    onboardingDone,
    demoMode,
    testMode,
    themeMode,
    toggleTheme,
    plan,
    setPlan,
    monthData,
    setMonthData,
    userProfile,
    handleSignOut,
    handleTestLogin,
    handleDemoMode,
    handleOnboardingComplete,
    handleRestartOnboarding,
    activateBuilderPlan,
  };
}
