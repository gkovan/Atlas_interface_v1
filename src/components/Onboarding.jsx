import { useState } from "react";
import { useTheme } from "../context/theme.js";
import ThemeToggle from "./ThemeToggle.jsx";
import { DEFAULT_PROFILE } from "../utils/storage.js";

import { STEPS } from "./onboarding/constants.js";
import { getSplitRecommendation } from "./onboarding/getSplitRecommendation.js";
import StepAboutYou from "./onboarding/StepAboutYou.jsx";
import StepFitnessBackground from "./onboarding/StepFitnessBackground.jsx";
import StepIntentFork from "./onboarding/StepIntentFork.jsx";
import StepGoals from "./onboarding/StepGoals.jsx";
import StepSchedule from "./onboarding/StepSchedule.jsx";
import StepSmartMatch from "./onboarding/StepSmartMatch.jsx";
import StepPlanImport from "./onboarding/StepPlanImport.jsx";

// Re-export for backward compatibility with other files that import from Onboarding
export { EQUIPMENT_OPTIONS, INJURY_OPTIONS, FOCUS_MUSCLES, GOAL_OPTIONS, EXPERIENCE_OPTIONS, SESSION_DURATIONS } from "./onboarding/constants.js";
export { getSplitRecommendation } from "./onboarding/getSplitRecommendation.js";

/*
  Flow architecture:
  Step 0: About You (all users)
  Step 1: Fitness Background (all users)
  Step 2: Intent Fork (all users) → sets profile.onboardingIntent

  Path A ("has_plan"):
    Step 3A: Plan Import → exits to builder

  Path B ("explore"):
    Step 3B: Goals
    Step 4B: Schedule (upgraded with day ranges + SMTWTFS)
    Step 5B: Smart Match → exits to builder with recommended plan

  Path C ("skip"):
    → exits directly to dashboard (no plan)
*/

// Map logical step numbers to the STEPS metadata array
function getStepMeta(logicalStep, intent) {
  if (logicalStep <= 2) return STEPS[logicalStep]; // 0=About You, 1=Background, 2=Intent Fork

  if (intent === "has_plan") {
    return { title: "How do you want to start?", subtitle: "Import an existing plan or build from scratch" };
  }
  if (intent === "explore") {
    if (logicalStep === 3) return STEPS[3]; // Goals
    if (logicalStep === 4) return STEPS[4]; // Schedule
    if (logicalStep === 5) return STEPS[5]; // Smart Match
  }
  return STEPS[0]; // fallback
}

function getTotalSteps(intent) {
  if (intent === "has_plan") return 4; // 0,1,2,3A
  if (intent === "explore") return 6; // 0,1,2,3B,4B,5B
  return 3; // shared steps only (0,1,2)
}

export default function Onboarding({ themeMode, onToggleTheme, onComplete, onStartBuilder, onSkip }) {
  const t = useTheme();
  const [step, setStep] = useState(0);
  const [profile, setProfile] = useState({ ...DEFAULT_PROFILE });
  const [weightWarning, setWeightWarning] = useState(null);
  const [weightWarningAcked, setWeightWarningAcked] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState(null);

  const intent = profile.onboardingIntent;

  // Reset weight warning acknowledgement when weight changes
  const handleProfileChange = (newProfile) => {
    if (newProfile.weightKg !== profile.weightKg) {
      setWeightWarning(null);
      setWeightWarningAcked(false);
    }
    setProfile(newProfile);
  };

  const canNext = () => {
    if (step === 0) return profile.displayName.trim().length > 0;
    if (step === 1) return profile.experienceLevel !== null && profile.equipment.length > 0;
    if (step === 2) return profile.onboardingIntent !== null;

    if (intent === "has_plan") {
      return true; // Step 3A handles its own navigation via callbacks
    }
    if (intent === "explore") {
      if (step === 3) return profile.primaryGoal !== null;
      if (step === 4) return profile.dayRange !== null && profile.sessionDuration !== null;
      if (step === 5) return selectedPlan !== null;
    }
    return true;
  };

  const getWeightWarning = () => {
    if (!profile.weightKg) return null;
    const isMetric = profile.unitPreference === "metric";
    const displayVal = isMetric ? profile.weightKg : Math.round(profile.weightKg * 2.205);
    if (displayVal > 500) return "are you sure? that seems like a lot";
    if (displayVal < 50) return "are you sure? that's awfully light";
    return null;
  };

  const handleNext = () => {
    if (!canNext()) return;
    // Weight validation on step 0
    if (step === 0) {
      const warning = getWeightWarning();
      if (warning && !weightWarningAcked) {
        setWeightWarning(warning);
        setWeightWarningAcked(true);
        return;
      }
    }
    setWeightWarning(null);
    setWeightWarningAcked(false);

    // Handle intent fork outcomes at step 2
    if (step === 2) {
      if (intent === "skip") {
        handleFinish("skip");
        return;
      }
      // "has_plan" and "explore" continue to step 3
      setStep(3);
      return;
    }

    // Handle SmartMatch completion (step 5B)
    if (intent === "explore" && step === 5) {
      handleFinish("explore");
      return;
    }

    setStep(step + 1);
  };

  const handleFinish = (finishIntent) => {
    const finalProfile = { ...profile, onboardingCompleted: true };
    if (finishIntent === "skip") {
      onComplete(finalProfile, { intent: "skip" });
    } else if (finishIntent === "explore") {
      onComplete(finalProfile, { intent: "explore", selectedPlan });
    } else if (finishIntent === "has_plan") {
      onComplete(finalProfile, { intent: "has_plan" });
    }
  };

  // Callbacks for Path A
  const handleImportPlan = (importedPlan) => {
    const finalProfile = { ...profile, onboardingCompleted: true };
    onComplete(finalProfile, { intent: "has_plan", importedPlan });
  };

  const handleBuildFromScratch = () => {
    const finalProfile = { ...profile, onboardingCompleted: true };
    onComplete(finalProfile, { intent: "has_plan", buildFromScratch: true });
  };

  const handleSelectPlan = (plan) => {
    setSelectedPlan(plan);
  };

  const stepMeta = getStepMeta(step, intent);
  const totalSteps = getTotalSteps(intent);
  const isLastStep = (intent === "explore" && step === 5) || (intent === "has_plan" && step === 3);
  const showPathAImport = intent === "has_plan" && step === 3;

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", padding: "40px 24px", position: "relative" }}>
      {/* Theme toggle */}
      <div style={{ position: "absolute", top: 28, right: 28 }}>
        <ThemeToggle mode={themeMode} onToggle={onToggleTheme} />
      </div>

      {/* Logo */}
      <div style={{ fontSize: 12, letterSpacing: 3, color: t.textDim, marginBottom: 8 }}>Atlas</div>

      {/* Progress bar */}
      <div style={{ display: "flex", gap: 6, marginBottom: 32, marginTop: 16 }}>
        {Array.from({ length: totalSteps }).map((_, i) => (
          <div key={i} style={{
            width: i === step ? 32 : 12, height: 4, borderRadius: 2,
            background: i <= step ? t.colors.primary : t.border,
            transition: "all 0.3s",
          }} />
        ))}
      </div>

      {/* Step header */}
      <div style={{ textAlign: "center", marginBottom: 32, maxWidth: 480 }}>
        <h2 style={{ fontSize: 24, fontWeight: 800, color: t.text, letterSpacing: -0.5, marginBottom: 8 }}>{stepMeta.title}</h2>
        <p style={{ fontSize: 14, color: t.textMuted }}>{stepMeta.subtitle}</p>
      </div>

      {/* Step content */}
      <div style={{ width: "100%", maxWidth: 560, flex: 1 }}>
        {step === 0 && <StepAboutYou profile={profile} onChange={handleProfileChange} t={t} weightWarning={weightWarning} />}
        {step === 1 && <StepFitnessBackground profile={profile} onChange={setProfile} t={t} />}
        {step === 2 && <StepIntentFork profile={profile} onChange={setProfile} t={t} />}

        {/* Path A: Import */}
        {showPathAImport && (
          <StepPlanImport
            onImport={handleImportPlan}
            onBuildFromScratch={handleBuildFromScratch}
            t={t}
          />
        )}

        {/* Path B: Explore */}
        {intent === "explore" && step === 3 && <StepGoals profile={profile} onChange={setProfile} t={t} />}
        {intent === "explore" && step === 4 && <StepSchedule profile={profile} onChange={setProfile} t={t} />}
        {intent === "explore" && step === 5 && (
          <StepSmartMatch
            profile={profile}
            selectedPlanKey={selectedPlan?.key}
            onSelectPlan={handleSelectPlan}
            t={t}
          />
        )}
      </div>

      {/* Navigation */}
      {!showPathAImport && (
        <div style={{
          display: "flex", justifyContent: "space-between", width: "100%", maxWidth: 560,
          marginTop: 32, paddingTop: 20, borderTop: `1px solid ${t.border}`,
        }}>
          <button onClick={() => step > 0 && setStep(step - 1)} style={{
            padding: "12px 28px", borderRadius: 10, fontSize: 13, fontWeight: 600, cursor: step > 0 ? "pointer" : "default",
            background: "transparent", border: `1px solid ${step > 0 ? t.borderLight : "transparent"}`,
            color: step > 0 ? t.textMuted : "transparent",
          }}>{"\u2190"} Back</button>

          {step === 2 && intent === "skip" ? (
            <button onClick={handleNext} style={{
              padding: "12px 32px", borderRadius: 10, fontSize: 13, fontWeight: 600,
              cursor: "pointer",
              background: t.alpha.primary._12,
              border: `1px solid ${t.colors.primary}`,
              color: t.colors.primary,
            }}>Skip for now {"\u2192"}</button>
          ) : isLastStep ? (
            <button onClick={handleNext} disabled={!canNext()} style={{
              padding: "12px 32px", borderRadius: 10, fontSize: 13, fontWeight: 700,
              cursor: canNext() ? "pointer" : "default",
              background: canNext() ? t.alpha.success._12 : t.surface2,
              border: `1px solid ${canNext() ? t.alpha.success._40 : t.border}`,
              color: canNext() ? t.colors.success : t.textDim,
            }}>{"\u2713"} {intent === "explore" ? "Open in Builder" : "Finish Setup"}</button>
          ) : (
            <button onClick={handleNext} style={{
              padding: "12px 32px", borderRadius: 10, fontSize: 13, fontWeight: 600,
              cursor: canNext() ? "pointer" : "default",
              background: canNext() ? t.alpha.primary._12 : t.surface2,
              border: `1px solid ${canNext() ? t.colors.primary : t.border}`,
              color: canNext() ? t.colors.primary : t.textDim,
            }}>Next {"\u2192"}</button>
          )}
        </div>
      )}
    </div>
  );
}
