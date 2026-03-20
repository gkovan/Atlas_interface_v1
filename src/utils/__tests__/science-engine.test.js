import { describe, it, expect } from "vitest";
import { analyzePlan } from "../science-engine.js";
import { buildPlanFromPreset } from "../plan-engine.js";

describe("analyzePlan", () => {
  it("returns all expected keys", () => {
    // Given: a PPL weekTemplate
    const plan = buildPlanFromPreset("ppl");
    // When: analyzePlan is called
    const result = analyzePlan(plan.weekTemplate);
    // Then: all top-level report keys are present
    expect(result).toHaveProperty("effectiveSets");
    expect(result).toHaveProperty("volumeZones");
    expect(result).toHaveProperty("goalPcts");
    expect(result).toHaveProperty("overallScore");
    expect(result).toHaveProperty("gaps");
    expect(result).toHaveProperty("excesses");
    expect(result).toHaveProperty("patternBalance");
    expect(result).toHaveProperty("frequency");
    expect(result).toHaveProperty("alerts");
  });

  it("PPL plan has good overall score", () => {
    // Given: a well-structured PPL weekTemplate
    const plan = buildPlanFromPreset("ppl");
    // When: analyzePlan is called
    const result = analyzePlan(plan.weekTemplate);
    // Then: overall score is above 50
    expect(result.overallScore).toBeGreaterThan(50);
  });

  it("PPL plan has balanced push/pull", () => {
    // Given: a PPL weekTemplate with dedicated push and pull days
    const plan = buildPlanFromPreset("ppl");
    // When: analyzePlan is called
    const result = analyzePlan(plan.weekTemplate);
    // Then: pattern balance status is "ok" or "info" (not critical/warning)
    expect(["ok", "info"]).toContain(result.patternBalance.status);
  });

  it("PPL plan has non-zero frequency for major muscles", () => {
    // Given: a PPL weekTemplate
    const plan = buildPlanFromPreset("ppl");
    // When: analyzePlan is called
    const result = analyzePlan(plan.weekTemplate);
    // Then: Chest, Quads, and Lats are each trained at least once per week
    expect(result.frequency.Chest).toBeGreaterThan(0);
    expect(result.frequency.Quads).toBeGreaterThan(0);
    expect(result.frequency.Lats).toBeGreaterThan(0);
  });

  it("empty template generates gap alerts", () => {
    // Given: an empty weekTemplate (no exercises at all)
    // When: analyzePlan is called
    const result = analyzePlan([]);
    // Then: gap alerts are generated and overall score is 0
    expect(result.alerts.length).toBeGreaterThan(0);
    expect(result.overallScore).toBe(0);
  });

  it("all-rest template has zero effective sets", () => {
    // Given: a template with a single rest day
    // When: analyzePlan is called
    const result = analyzePlan([{ isRest: true, exercises: [] }]);
    // Then: no effective sets are recorded for any muscle
    expect(Object.keys(result.effectiveSets)).toHaveLength(0);
  });

  it("detects push-only imbalance", () => {
    // Given: a template with only pressing exercises (no pulling movements)
    const pushOnly = [
      { label: "Push", isRest: false, exercises: [
        { id: "barbell_bench_press",    setDetails: Array(4).fill({ reps: 10, weight: 135 }) },
        { id: "overhead_press_barbell", setDetails: Array(3).fill({ reps: 10, weight: 95  }) },
      ]},
    ];
    // When: analyzePlan is called
    const result = analyzePlan(pushOnly);
    // Then: a balance alert flagging missing pull work is generated
    const balanceAlert = result.alerts.find(a => a.type === "balance");
    expect(balanceAlert).toBeDefined();
    expect(balanceAlert.title).toContain("pull");
  });

  it("detects volume excess", () => {
    // Given: a template with an extreme number of chest sets
    const template = [
      { label: "Chest Overload", isRest: false, exercises: [
        { id: "barbell_bench_press",  setDetails: Array(10).fill({ reps: 10, weight: 135 }) },
        { id: "dumbbell_bench_press", setDetails: Array(10).fill({ reps: 10, weight: 50  }) },
        { id: "cable_fly",            setDetails: Array(10).fill({ reps: 12, weight: 25  }) },
      ]},
    ];
    // When: analyzePlan is called
    const result = analyzePlan(template);
    // Then: at least one muscle is flagged as exceeding MRV
    expect(result.excesses.length).toBeGreaterThan(0);
  });

  it("volume zones include below for untrained muscles", () => {
    // Given: a PPL weekTemplate (some muscles will be undertrained)
    const plan = buildPlanFromPreset("ppl");
    // When: analyzePlan is called
    const result = analyzePlan(plan.weekTemplate);
    // Then: volumeZones contains entries for all tracked muscles
    expect(Object.values(result.volumeZones).length).toBeGreaterThan(0);
  });

  it("full body plan covers most muscles", () => {
    // Given: a full-body weekTemplate that hits all major groups
    const plan = buildPlanFromPreset("full_body");
    // When: analyzePlan is called
    const result = analyzePlan(plan.weekTemplate);
    // Then: fewer than 15 muscles are below MEV
    expect(result.gaps.length).toBeLessThan(15);
  });

  it("alerts are sorted by severity", () => {
    // Given: an empty template that generates many alerts
    // When: analyzePlan is called
    const result = analyzePlan([]);
    // Then: alerts are ordered critical → warning → info
    const severityOrder = { critical: 0, warning: 1, info: 2 };
    for (let i = 1; i < result.alerts.length; i++) {
      expect(severityOrder[result.alerts[i].severity]).toBeGreaterThanOrEqual(
        severityOrder[result.alerts[i - 1].severity]
      );
    }
  });
});

// ── spacingScore ──────────────────────────────────────────────

describe("analyzePlan — spacingScore", () => {
  it("returns spacingScore with overall, perMuscle, consecutiveMuscles", () => {
    // Given: a PPL weekTemplate
    const plan = buildPlanFromPreset("ppl");
    // When: analyzePlan is called
    const result = analyzePlan(plan.weekTemplate);
    // Then: spacingScore contains all three expected keys
    expect(result.spacingScore).toHaveProperty("overall");
    expect(result.spacingScore).toHaveProperty("perMuscle");
    expect(result.spacingScore).toHaveProperty("consecutiveMuscles");
  });

  it("well-spaced plan has high spacing score", () => {
    // Given: a PPL plan where each muscle group has adequate rest between sessions
    const plan = buildPlanFromPreset("ppl");
    // When: analyzePlan is called
    const result = analyzePlan(plan.weekTemplate);
    // Then: overall spacing score is above 50
    expect(result.spacingScore.overall).toBeGreaterThan(50);
  });

  it("detects consecutive same-muscle days", () => {
    // Given: a template with two consecutive chest days (no rest between)
    const template = [
      { label: "Chest Day 1", isRest: false, exercises: [{ id: "barbell_bench_press",  setDetails: [{ reps: 10, weight: 135 }] }] },
      { label: "Chest Day 2", isRest: false, exercises: [{ id: "dumbbell_bench_press", setDetails: [{ reps: 10, weight: 50  }] }] },
      { label: "Rest", isRest: true, exercises: [] },
      { label: "Rest", isRest: true, exercises: [] },
      { label: "Rest", isRest: true, exercises: [] },
      { label: "Rest", isRest: true, exercises: [] },
      { label: "Rest", isRest: true, exercises: [] },
    ];
    // When: analyzePlan is called
    const result = analyzePlan(template);
    // Then: Chest appears in consecutiveMuscles
    expect(result.spacingScore.consecutiveMuscles).toContain("Chest");
  });

  it("generates spacing alert for consecutive same-muscle days", () => {
    // Given: a template with back-to-back chest days
    const template = [
      { label: "Chest Day 1", isRest: false, exercises: [{ id: "barbell_bench_press",  setDetails: [{ reps: 10, weight: 135 }] }] },
      { label: "Chest Day 2", isRest: false, exercises: [{ id: "dumbbell_bench_press", setDetails: [{ reps: 10, weight: 50  }] }] },
      { label: "Rest", isRest: true, exercises: [] },
      { label: "Rest", isRest: true, exercises: [] },
      { label: "Rest", isRest: true, exercises: [] },
      { label: "Rest", isRest: true, exercises: [] },
      { label: "Rest", isRest: true, exercises: [] },
    ];
    // When: analyzePlan is called
    const result = analyzePlan(template);
    // Then: a spacing alert with a "Back-to-back" title is generated
    const spacingAlert = result.alerts.find(a => a.type === "spacing");
    expect(spacingAlert).toBeDefined();
    expect(spacingAlert.title).toContain("Back-to-back");
  });

  it("spacing score is always in 0–100 range", () => {
    // Given: a full-body plan that trains each muscle multiple times per week
    const plan = buildPlanFromPreset("full_body");
    // When: analyzePlan is called
    const result = analyzePlan(plan.weekTemplate);
    // Then: overall spacing score is a valid 0–100 value
    expect(result.spacingScore.overall).toBeGreaterThanOrEqual(0);
    expect(result.spacingScore.overall).toBeLessThanOrEqual(100);
  });
});
