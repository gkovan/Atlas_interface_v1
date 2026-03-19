import { useState } from "react";
import { useTheme } from "../context/theme.js";
import { useIsMobile } from "../hooks/useIsMobile.js";
import ThemeToggle from "../components/ThemeToggle.jsx";
import StepGoalSplit from "../components/StepGoalSplit.jsx";
import StepSchedule from "../components/StepSchedule.jsx";
import StepExercises from "../components/StepExercises.jsx";
import StepReview from "../components/StepReview.jsx";
import BuilderSidebar from "../components/BuilderSidebar.jsx";
import ErrorBoundary from "../components/ErrorBoundary.jsx";

const BUILDER_STEPS = [
  { key: "split", label: "Plan" },
  { key: "schedule", label: "Schedule" },
  { key: "exercises", label: "Exercises" },
  { key: "review", label: "Review" },
];

export { BUILDER_STEPS };

export default function BuilderLayout({
  builderPlan, builderStep, setBuilderStep, setBuilderPlan,
  canUndo, canRedo, undo, redo,
  canNext, onCancel, onActivate,
  themeMode, toggleTheme,
}) {
  const t = useTheme();
  const isMobile = useIsMobile();
  const [showMobileSidebar, setShowMobileSidebar] = useState(false);

  return (
    <ErrorBoundary>
      <div style={{ maxWidth: 1400, margin: "0 auto", padding: isMobile ? "16px 16px" : "36px 36px", color: t.text, transition: "color 0.3s" }}>
        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: isMobile ? "center" : "flex-start", marginBottom: isMobile ? 20 : 36, flexWrap: isMobile ? "wrap" : "nowrap", gap: isMobile ? 12 : 0 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 12, color: t.textDim, marginBottom: 6 }}>Plan Builder</div>
            <h1 style={{ fontSize: isMobile ? 22 : 28, fontWeight: 800, letterSpacing: -0.5, color: t.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{builderPlan.splitName || "Build Your Plan"}</h1>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: isMobile ? 8 : 12, flexShrink: 0 }}>
            {/* Step indicator - compact on mobile */}
            <div style={{ display: "inline-flex", gap: isMobile ? 2 : 4, background: t.surface2, borderRadius: isMobile ? 10 : 16, padding: isMobile ? 3 : 4, alignItems: "center" }}>
              {BUILDER_STEPS.map((s, i) => (
                <div key={s.key} style={{ display: "flex", alignItems: "center", gap: isMobile ? 2 : 4 }}>
                  <button onClick={() => i <= builderStep && setBuilderStep(i)} style={{
                    fontSize: isMobile ? 11 : 12, padding: isMobile ? "6px 10px" : "7px 14px", borderRadius: isMobile ? 8 : 12, cursor: i <= builderStep ? "pointer" : "default",
                    background: i === builderStep ? t.surface : "transparent",
                    border: "none",
                    color: i === builderStep ? t.text : i < builderStep ? t.colors.success : t.textDim,
                    fontWeight: i === builderStep ? 600 : 400,
                    boxShadow: i === builderStep ? t.shadow : "none",
                    transition: "all 0.2s ease",
                  }}>{i < builderStep ? "\u2713 " : ""}{isMobile && i !== builderStep ? "" : s.label}{isMobile && i !== builderStep && i < builderStep ? "\u2713" : ""}</button>
                  {i < BUILDER_STEPS.length - 1 && !isMobile && <span style={{ color: t.textFaint, fontSize: 10 }}>&rarr;</span>}
                </div>
              ))}
            </div>
            {!isMobile && (
              <>
                <div style={{ display: "flex", gap: 4 }}>
                  <button onClick={undo} disabled={!canUndo} title="Undo (Ctrl+Z)" style={{ padding: "6px 10px", borderRadius: 10, border: `1px solid ${t.border}`, background: t.surface, color: canUndo ? t.textMuted : t.textFaint, cursor: canUndo ? "pointer" : "default", fontSize: 13, fontWeight: 700, opacity: canUndo ? 1 : 0.35 }}>{"\u21A9"}</button>
                  <button onClick={redo} disabled={!canRedo} title="Redo (Ctrl+Shift+Z)" style={{ padding: "6px 10px", borderRadius: 10, border: `1px solid ${t.border}`, background: t.surface, color: canRedo ? t.textMuted : t.textFaint, cursor: canRedo ? "pointer" : "default", fontSize: 13, fontWeight: 700, opacity: canRedo ? 1 : 0.35 }}>{"\u21AA"}</button>
                </div>
                <ThemeToggle mode={themeMode} onToggle={toggleTheme} />
              </>
            )}
          </div>
        </div>

        {/* Content */}
        <div style={{ display: "grid", gridTemplateColumns: !isMobile && builderStep >= 1 ? "1fr 320px" : "1fr", gap: 32 }}>
          <div>
            {builderStep === 0 && <StepGoalSplit plan={builderPlan} onChange={setBuilderPlan} />}
            {builderStep === 1 && <StepSchedule plan={builderPlan} onChange={setBuilderPlan} />}
            {builderStep === 2 && <StepExercises plan={builderPlan} onChange={setBuilderPlan} />}
            {builderStep === 3 && <StepReview plan={builderPlan} />}

            {/* Mobile: show analysis toggle button */}
            {isMobile && builderStep >= 1 && (
              <button
                onClick={() => setShowMobileSidebar(!showMobileSidebar)}
                style={{
                  width: "100%",
                  padding: "12px 16px",
                  marginTop: 16,
                  borderRadius: 10,
                  border: `1px solid ${t.border}`,
                  background: t.surface2,
                  color: t.textMuted,
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                }}
              >
                {showMobileSidebar ? "Hide Analysis" : "Show Plan Analysis"}
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" style={{ transform: showMobileSidebar ? "rotate(180deg)" : "none", transition: "transform 0.2s" }}>
                  <path d="M4 6L8 10L12 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </button>
            )}

            {/* Mobile sidebar (inline, collapsible) */}
            {isMobile && builderStep >= 1 && showMobileSidebar && (
              <div style={{ marginTop: 16 }}>
                <BuilderSidebar plan={builderPlan} />
              </div>
            )}

            {/* Nav buttons */}
            <div style={{ display: "flex", justifyContent: "space-between", marginTop: 32, paddingTop: 24, borderTop: `1px solid ${t.border}`, gap: 12 }}>
              <button onClick={onCancel} style={{ padding: isMobile ? "12px 16px" : "12px 24px", borderRadius: 14, fontSize: 13, fontWeight: 600, cursor: "pointer", background: t.surface, border: `1px solid ${t.border}`, color: t.textMuted, boxShadow: t.shadow, flex: isMobile ? 1 : "none" }}>{builderStep > 0 ? "\u2190 Back" : "\u2190 Cancel"}</button>
              {builderStep < 3 ? (
                <button onClick={() => canNext && setBuilderStep(builderStep + 1)} style={{ padding: isMobile ? "12px 16px" : "12px 28px", borderRadius: 14, fontSize: 13, fontWeight: 600, cursor: canNext ? "pointer" : "default", background: canNext ? t.ctaBg : t.surface2, border: "none", color: canNext ? t.ctaText : t.textDim, flex: isMobile ? 1 : "none" }}>Next: {BUILDER_STEPS[builderStep + 1]?.label} &rarr;</button>
              ) : (
                <button onClick={onActivate} style={{ padding: isMobile ? "12px 16px" : "12px 28px", borderRadius: 14, fontSize: 13, fontWeight: 700, cursor: "pointer", background: t.colors.success, border: "none", color: "#FFFFFF", flex: isMobile ? 1 : "none" }}>{"\u2713"} Activate Plan</button>
              )}
            </div>
          </div>
          {!isMobile && builderStep >= 1 && <div style={{ position: "sticky", top: 20, alignSelf: "start", maxHeight: "calc(100vh - 60px)", overflowY: "auto" }}><BuilderSidebar plan={builderPlan} /></div>}
        </div>
      </div>
    </ErrorBoundary>
  );
}
