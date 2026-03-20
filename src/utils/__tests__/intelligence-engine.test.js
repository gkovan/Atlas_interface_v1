import { describe, it, expect } from "vitest";
import { generateReport, generateSummary } from "../intelligence-engine.js";
import { buildPlanFromPreset, buildMonthFromPlan } from "../plan-engine.js";

// ── Test helpers ──────────────────────────────────────────────

function makePlan() {
  return buildPlanFromPreset("ppl");
}

function makeMonthData(plan) {
  return buildMonthFromPlan(plan);
}

function makeLogs(monthData, planId, { fillRate = 1.0, weight = 100, reps = 10 } = {}) {
  const logs = {};
  monthData.forEach(week => {
    week.days.forEach(day => {
      if (day.isRest) return;
      if (fillRate < 1.0 && Math.random() > fillRate) return;
      const key = day.workoutId || `${planId}:${day.dayNum}`;
      const dayLog = {};
      day.exercises.forEach((ex, ei) => {
        ex.sets.forEach((_, si) => {
          dayLog[`${ei}_${si}`] = { w: weight, reps };
        });
      });
      logs[key] = dayLog;
    });
  });
  return logs;
}

// ── Tests ─────────────────────────────────────────────────────

describe("generateReport", () => {
  it("returns all expected top-level keys", () => {
    // Given: a PPL plan with no logs
    const plan = makePlan();
    // When: generateReport is called
    const report = generateReport({ weekTemplate: plan.weekTemplate });
    // Then: all top-level keys are present
    expect(report).toHaveProperty("generatedAt");
    expect(report).toHaveProperty("readiness");
    expect(report).toHaveProperty("planAnalysis");
    expect(report).toHaveProperty("progress");
    expect(report).toHaveProperty("intelligence");
    expect(report).toHaveProperty("suggestions");
  });

  it("readiness has overall score and components", () => {
    // Given: a PPL plan with no logs
    const plan = makePlan();
    // When: generateReport is called
    const report = generateReport({ weekTemplate: plan.weekTemplate });
    // Then: readiness.overall is 0–100 and all component keys exist
    expect(report.readiness.overall).toBeGreaterThanOrEqual(0);
    expect(report.readiness.overall).toBeLessThanOrEqual(100);
    expect(report.readiness.components).toHaveProperty("planQuality");
    expect(report.readiness.components).toHaveProperty("executionConsistency");
    expect(report.readiness.components).toHaveProperty("progressionTrend");
  });

  it("plan-only report (no logs) uses planQuality as sole readiness signal", () => {
    // Given: a PPL plan with no logs
    const plan = makePlan();
    // When: generateReport is called without logs
    const report = generateReport({ weekTemplate: plan.weekTemplate });
    // Then: overall readiness equals planQuality and executionConsistency is 0
    expect(report.readiness.overall).toBe(report.readiness.components.planQuality);
    expect(report.readiness.components.executionConsistency).toBe(0);
  });

  it("includes plan analysis from science-engine", () => {
    // Given: a PPL plan with no logs
    const plan = makePlan();
    // When: generateReport is called
    const report = generateReport({ weekTemplate: plan.weekTemplate });
    // Then: planAnalysis has a positive score, alerts, and effectiveSets
    expect(report.planAnalysis.overallScore).toBeGreaterThan(0);
    expect(report.planAnalysis.alerts).toBeDefined();
    expect(report.planAnalysis.effectiveSets).toBeDefined();
  });

  it("includes progress data when logs are provided", () => {
    // Given: a PPL plan with a full month of completed logs
    const plan = makePlan();
    const monthData = makeMonthData(plan);
    const logs = makeLogs(monthData, plan.planId);
    // When: generateReport is called with logs and monthData
    const report = generateReport({
      weekTemplate: plan.weekTemplate,
      logs,
      monthData,
      planId: plan.planId,
    });
    // Then: progress reflects the logged workouts
    expect(report.progress.overview.totalWorkouts).toBeGreaterThan(0);
    expect(report.progress.completion.pct).toBeGreaterThan(0);
    expect(report.progress.weeklyTrend.length).toBeGreaterThan(0);
  });

  it("computes volume adherence when logs exist", () => {
    // Given: a PPL plan with a full month of completed logs
    const plan = makePlan();
    const monthData = makeMonthData(plan);
    const logs = makeLogs(monthData, plan.planId);
    // When: generateReport is called with logs
    const report = generateReport({
      weekTemplate: plan.weekTemplate,
      logs,
      monthData,
      planId: plan.planId,
    });
    // Then: volumeAdherence has entries with planned, actual, ratio, status
    const adherence = report.intelligence.volumeAdherence;
    expect(Object.keys(adherence).length).toBeGreaterThan(0);
    const first = Object.values(adherence)[0];
    expect(first).toHaveProperty("planned");
    expect(first).toHaveProperty("actual");
    expect(first).toHaveProperty("ratio");
    expect(first).toHaveProperty("status");
  });

  it("computes strength trends when exercise history exists", () => {
    // Given: a PPL plan with a full month of completed logs
    const plan = makePlan();
    const monthData = makeMonthData(plan);
    const logs = makeLogs(monthData, plan.planId);
    // When: generateReport is called with logs
    const report = generateReport({
      weekTemplate: plan.weekTemplate,
      logs,
      monthData,
      planId: plan.planId,
    });
    // Then: strengthTrends has entries with direction and sessions
    const trends = report.intelligence.strengthTrends;
    expect(Object.keys(trends).length).toBeGreaterThan(0);
    const first = Object.values(trends)[0];
    expect(first).toHaveProperty("direction");
    expect(first).toHaveProperty("sessions");
  });

  it("includes muscle balance status", () => {
    // Given: a PPL plan with no logs
    const plan = makePlan();
    // When: generateReport is called
    const report = generateReport({ weekTemplate: plan.weekTemplate });
    // Then: muscleBalance has patternBalance, imbalances, and isBalanced
    const balance = report.intelligence.muscleBalance;
    expect(balance).toHaveProperty("patternBalance");
    expect(balance).toHaveProperty("imbalances");
    expect(balance).toHaveProperty("isBalanced");
  });

  it("includes gap suggestions", () => {
    // Given: a PPL plan with no logs
    const plan = makePlan();
    // When: generateReport is called
    const report = generateReport({ weekTemplate: plan.weekTemplate });
    // Then: suggestions.gapFills is an array
    expect(report.suggestions).toHaveProperty("gapFills");
    expect(Array.isArray(report.suggestions.gapFills)).toBe(true);
  });

  it("empty plan generates valid report", () => {
    // Given: an empty weekTemplate
    // When: generateReport is called
    const report = generateReport({ weekTemplate: [] });
    // Then: readiness is 0, planScore is 0, and alerts are present
    expect(report.readiness.overall).toBe(0);
    expect(report.planAnalysis.overallScore).toBe(0);
    expect(report.planAnalysis.alerts.length).toBeGreaterThan(0);
  });
});

describe("generateSummary", () => {
  it("returns lightweight summary object", () => {
    // Given: a PPL plan with no logs
    const plan = makePlan();
    // When: generateSummary is called
    const summary = generateSummary({ weekTemplate: plan.weekTemplate });
    // Then: all expected summary keys are present
    expect(summary).toHaveProperty("readiness");
    expect(summary).toHaveProperty("planScore");
    expect(summary).toHaveProperty("completionPct");
    expect(summary).toHaveProperty("totalWorkouts");
    expect(summary).toHaveProperty("streak");
    expect(summary).toHaveProperty("alertCount");
    expect(summary).toHaveProperty("gapCount");
  });

  it("readiness is a number 0-100", () => {
    // Given: a PPL plan with no logs
    const plan = makePlan();
    // When: generateSummary is called
    const summary = generateSummary({ weekTemplate: plan.weekTemplate });
    // Then: readiness is a number in the 0–100 range
    expect(typeof summary.readiness).toBe("number");
    expect(summary.readiness).toBeGreaterThanOrEqual(0);
    expect(summary.readiness).toBeLessThanOrEqual(100);
  });
});
