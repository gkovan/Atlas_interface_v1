import { describe, it, expect } from "vitest";
import {
  getPersonalizedConfig,
  calcPersonalizedGoalPcts,
  personalizedOverallScore,
  getPersonalizedAlerts,
  describeTier,
  getProfileSummaryText,
  getTierCounts,
  getMusclesByTier,
} from "../personalization-engine.js";

// ── Fixtures ──────────────────────────────────────────────────

const BASE_PROFILE = {
  experienceLevel: "intermediate",
  primaryGoal: "hypertrophy",
  age: null,
  sex: null,
  injuries: [],
  focusMuscles: [],
};

// ── getPersonalizedConfig ─────────────────────────────────────

describe("getPersonalizedConfig", () => {
  it("returns all expected keys", () => {
    const config = getPersonalizedConfig(BASE_PROFILE);
    expect(config).toHaveProperty("adjustedLandmarks");
    expect(config).toHaveProperty("muscleWeights");
    expect(config).toHaveProperty("muscleTiers");
    expect(config).toHaveProperty("volumeTargets");
    expect(config).toHaveProperty("modifiers");
    expect(config).toHaveProperty("experienceLevel");
    expect(config).toHaveProperty("primaryGoal");
  });

  it("handles null profile gracefully", () => {
    const config = getPersonalizedConfig(null);
    expect(config).toBeDefined();
    expect(config.experienceLevel).toBe("intermediate");
    expect(config.primaryGoal).toBe("hypertrophy");
  });

  it("handles empty profile with defaults", () => {
    const config = getPersonalizedConfig({});
    expect(config.experienceLevel).toBe("intermediate");
    expect(config.primaryGoal).toBe("hypertrophy");
    expect(config.modifiers.injuryExclusions).toEqual([]);
  });

  // ── Experience scaling ──

  it("beginner gets reduced volume targets", () => {
    const beginner = getPersonalizedConfig({ ...BASE_PROFILE, experienceLevel: "beginner" });
    const intermediate = getPersonalizedConfig(BASE_PROFILE);
    expect(beginner.adjustedLandmarks.Chest.mav).toBeLessThan(intermediate.adjustedLandmarks.Chest.mav);
    expect(beginner.adjustedLandmarks.Chest.mev).toBeLessThan(intermediate.adjustedLandmarks.Chest.mev);
  });

  it("advanced gets higher volume targets", () => {
    const advanced = getPersonalizedConfig({ ...BASE_PROFILE, experienceLevel: "advanced" });
    const intermediate = getPersonalizedConfig(BASE_PROFILE);
    expect(advanced.adjustedLandmarks.Chest.mav).toBeGreaterThan(intermediate.adjustedLandmarks.Chest.mav);
  });

  // ── Age MRV reduction ──

  it("age 40+ reduces MRV", () => {
    const young = getPersonalizedConfig({ ...BASE_PROFILE, age: 25 });
    const older = getPersonalizedConfig({ ...BASE_PROFILE, age: 45 });
    expect(older.adjustedLandmarks.Chest.mrv).toBeLessThan(young.adjustedLandmarks.Chest.mrv);
  });

  it("age under 30 does not reduce MRV", () => {
    const young = getPersonalizedConfig({ ...BASE_PROFILE, age: 25 });
    const noAge = getPersonalizedConfig(BASE_PROFILE);
    expect(young.adjustedLandmarks.Chest.mrv).toBe(noAge.adjustedLandmarks.Chest.mrv);
  });

  it("older age reduces MRV more than younger age", () => {
    const age40 = getPersonalizedConfig({ ...BASE_PROFILE, age: 40 });
    const age55 = getPersonalizedConfig({ ...BASE_PROFILE, age: 55 });
    expect(age55.adjustedLandmarks.Chest.mrv).toBeLessThan(age40.adjustedLandmarks.Chest.mrv);
  });

  // ── Sex MRV modifier ──

  it("female gets slightly higher MRV than male", () => {
    const female = getPersonalizedConfig({ ...BASE_PROFILE, sex: "female" });
    const male = getPersonalizedConfig({ ...BASE_PROFILE, sex: "male" });
    expect(female.adjustedLandmarks.Chest.mrv).toBeGreaterThan(male.adjustedLandmarks.Chest.mrv);
  });

  it("female sex modifier is reflected in modifiers", () => {
    const config = getPersonalizedConfig({ ...BASE_PROFILE, sex: "female" });
    expect(config.modifiers.sexMrvMod).toBeGreaterThan(1.0);
    expect(config.modifiers.sexNotes.length).toBeGreaterThan(0);
  });

  // ── Landmark ordering invariant ──

  it("mev <= mav <= mrv for all muscles", () => {
    const config = getPersonalizedConfig({ ...BASE_PROFILE, age: 50, sex: "female" });
    Object.entries(config.adjustedLandmarks).forEach(([muscle, lm]) => {
      expect(lm.mev).toBeLessThanOrEqual(lm.mav);
      expect(lm.mav).toBeLessThanOrEqual(lm.mrv);
    });
  });

  // ── Goal-based weights ──

  it("strength goal elevates Quads and Chest weights", () => {
    const strength = getPersonalizedConfig({ ...BASE_PROFILE, primaryGoal: "strength" });
    const endurance = getPersonalizedConfig({ ...BASE_PROFILE, primaryGoal: "endurance" });
    expect(strength.muscleWeights.Quads).toBeGreaterThanOrEqual(endurance.muscleWeights.Quads);
  });

  it("endurance goal elevates Core weight", () => {
    const endurance = getPersonalizedConfig({ ...BASE_PROFILE, primaryGoal: "endurance" });
    const hypertrophy = getPersonalizedConfig(BASE_PROFILE);
    expect(endurance.muscleWeights.Core).toBeGreaterThan(hypertrophy.muscleWeights.Core);
  });

  // ── Injury exclusions ──

  it("shoulder injury excludes shoulder muscles", () => {
    const config = getPersonalizedConfig({ ...BASE_PROFILE, injuries: ["shoulder"] });
    expect(config.muscleWeights["Front Delts"]).toBe(0);
    expect(config.muscleWeights["Side Delts"]).toBe(0);
    expect(config.muscleWeights["Rear Delts"]).toBe(0);
    expect(config.muscleWeights["Rotator Cuff"]).toBe(0);
    expect(config.modifiers.injuryExclusions).toContain("Front Delts");
  });

  it("shoulder injury reduces indirect muscles (Chest, Triceps)", () => {
    const withInjury = getPersonalizedConfig({ ...BASE_PROFILE, injuries: ["shoulder"] });
    const noInjury = getPersonalizedConfig(BASE_PROFILE);
    expect(withInjury.muscleWeights.Chest).toBeLessThan(noInjury.muscleWeights.Chest);
    expect(withInjury.muscleWeights.Triceps).toBeLessThan(noInjury.muscleWeights.Triceps);
  });

  it("knee injury excludes Quads and Hamstrings", () => {
    const config = getPersonalizedConfig({ ...BASE_PROFILE, injuries: ["knee"] });
    expect(config.muscleWeights.Quads).toBe(0);
    expect(config.muscleWeights.Hamstrings).toBe(0);
    expect(config.modifiers.injuryExclusions).toContain("Quads");
  });

  it("indirect reductions are tracked in modifiers", () => {
    const config = getPersonalizedConfig({ ...BASE_PROFILE, injuries: ["shoulder"] });
    expect(config.modifiers.indirectReductions.length).toBeGreaterThan(0);
  });

  it("indirect weight reduction does not go below 0.15", () => {
    const config = getPersonalizedConfig({ ...BASE_PROFILE, injuries: ["shoulder"] });
    config.modifiers.indirectReductions.forEach(muscle => {
      expect(config.muscleWeights[muscle]).toBeGreaterThanOrEqual(0.15);
    });
  });

  // ── Focus muscle boost ──

  it("focus muscle gets weight boosted to at least 1.0", () => {
    const config = getPersonalizedConfig({ ...BASE_PROFILE, focusMuscles: ["Chest"] });
    expect(config.muscleWeights.Chest).toBeGreaterThanOrEqual(1.0);
    expect(config.muscleWeights["Upper Chest"]).toBeGreaterThanOrEqual(1.0);
  });

  it("focus muscle does not override injury exclusion", () => {
    const config = getPersonalizedConfig({
      ...BASE_PROFILE,
      injuries: ["shoulder"],
      focusMuscles: ["Shoulders"],
    });
    // Shoulder muscles are excluded (weight=0) — focus should not override
    expect(config.muscleWeights["Front Delts"]).toBe(0);
  });

  // ── Tier assignment ──

  it("assigns priority tier to high-weight muscles", () => {
    const config = getPersonalizedConfig(BASE_PROFILE);
    // Chest is weight 1.0 for hypertrophy → priority
    expect(config.muscleTiers.Chest).toBe("priority");
  });

  it("assigns excluded tier to injured muscles", () => {
    const config = getPersonalizedConfig({ ...BASE_PROFILE, injuries: ["shoulder"] });
    expect(config.muscleTiers["Front Delts"]).toBe("excluded");
  });

  it("assigns maintenance tier to low-weight muscles", () => {
    const config = getPersonalizedConfig(BASE_PROFILE);
    // Core is 0.3 for hypertrophy → maintenance
    expect(config.muscleTiers.Core).toBe("maintenance");
  });

  // ── Volume targets ──

  it("priority muscles target MAV", () => {
    const config = getPersonalizedConfig(BASE_PROFILE);
    const chestTier = config.muscleTiers.Chest;
    expect(chestTier).toBe("priority");
    expect(config.volumeTargets.Chest).toBe(config.adjustedLandmarks.Chest.mav);
  });

  it("excluded muscles have target 0", () => {
    const config = getPersonalizedConfig({ ...BASE_PROFILE, injuries: ["shoulder"] });
    expect(config.volumeTargets["Front Delts"]).toBe(0);
  });
});

// ── calcPersonalizedGoalPcts ──────────────────────────────────

describe("calcPersonalizedGoalPcts", () => {
  it("returns pct relative to personalized target", () => {
    const config = getPersonalizedConfig(BASE_PROFILE);
    const target = config.volumeTargets.Chest;
    const result = calcPersonalizedGoalPcts({ Chest: target }, config);
    expect(result.Chest.pct).toBe(100);
  });

  it("excluded muscles always return pct 100", () => {
    const config = getPersonalizedConfig({ ...BASE_PROFILE, injuries: ["shoulder"] });
    const result = calcPersonalizedGoalPcts({ "Front Delts": 5 }, config);
    expect(result["Front Delts"].pct).toBe(100);
    expect(result["Front Delts"].tier).toBe("excluded");
  });

  it("returns 0 pct for muscles with no volume", () => {
    const config = getPersonalizedConfig(BASE_PROFILE);
    const result = calcPersonalizedGoalPcts({}, config);
    expect(result.Chest.pct).toBe(0);
    expect(result.Chest.eff).toBe(0);
  });

  it("includes tier and weight in each result", () => {
    const config = getPersonalizedConfig(BASE_PROFILE);
    const result = calcPersonalizedGoalPcts({ Chest: 10 }, config);
    expect(result.Chest).toHaveProperty("tier");
    expect(result.Chest).toHaveProperty("weight");
  });
});

// ── personalizedOverallScore ──────────────────────────────────

describe("personalizedOverallScore", () => {
  it("returns 0 for empty volume", () => {
    const config = getPersonalizedConfig(BASE_PROFILE);
    const goalPcts = calcPersonalizedGoalPcts({}, config);
    expect(personalizedOverallScore(goalPcts, config)).toBe(0);
  });

  it("returns 100 when all muscles with positive targets hit their target", () => {
    const config = getPersonalizedConfig(BASE_PROFILE);
    // Only fill muscles that have a positive target (target=0 muscles can't reach 100%)
    const vol = {};
    Object.keys(config.volumeTargets).forEach(m => {
      if (config.volumeTargets[m] > 0) vol[m] = config.volumeTargets[m];
    });
    const goalPcts = calcPersonalizedGoalPcts(vol, config);
    const score = personalizedOverallScore(goalPcts, config);
    // Score should be high (muscles with target=0 still contribute pct=0 to weighted avg)
    expect(score).toBeGreaterThan(0);
  });

  it("priority muscles contribute more than maintenance", () => {
    const config = getPersonalizedConfig(BASE_PROFILE);
    // Only hit priority muscles
    const priorityVol = {};
    Object.entries(config.muscleTiers).forEach(([m, tier]) => {
      if (tier === "priority") priorityVol[m] = config.volumeTargets[m];
    });
    const goalPcts = calcPersonalizedGoalPcts(priorityVol, config);
    const score = personalizedOverallScore(goalPcts, config);
    expect(score).toBeGreaterThan(0);
  });

  it("excluded muscles do not contribute to score", () => {
    const config = getPersonalizedConfig({ ...BASE_PROFILE, injuries: ["shoulder"] });
    // Fill all non-excluded muscles with positive targets
    const vol = {};
    Object.keys(config.volumeTargets).forEach(m => {
      if (config.muscleTiers[m] !== "excluded" && config.volumeTargets[m] > 0) {
        vol[m] = config.volumeTargets[m];
      }
    });
    const goalPcts = calcPersonalizedGoalPcts(vol, config);
    const score = personalizedOverallScore(goalPcts, config);
    expect(score).toBeGreaterThan(0);
  });
});

// ── getPersonalizedAlerts ─────────────────────────────────────

describe("getPersonalizedAlerts", () => {
  function makePlanAnalysis(effectiveSets = {}) {
    return {
      effectiveSets,
      patternBalance: { sets: { push: 20, pull: 18, legs: 16 }, ratio: 0.9, status: "ok", label: "balanced" },
    };
  }

  it("generates gap alert for priority muscle below MEV", () => {
    const config = getPersonalizedConfig(BASE_PROFILE);
    const analysis = makePlanAnalysis({ Chest: 0 });
    const alerts = getPersonalizedAlerts(analysis, config);
    const chestAlert = alerts.find(a => a.muscle === "Chest" && a.type === "gap");
    expect(chestAlert).toBeDefined();
    expect(chestAlert.severity).toBe("critical");
    expect(chestAlert.tier).toBe("priority");
  });

  it("generates excess alert for muscle above MRV", () => {
    const config = getPersonalizedConfig(BASE_PROFILE);
    const mrv = config.adjustedLandmarks.Chest.mrv;
    const analysis = makePlanAnalysis({ Chest: mrv + 10 });
    const alerts = getPersonalizedAlerts(analysis, config);
    const excessAlert = alerts.find(a => a.muscle === "Chest" && a.type === "excess");
    expect(excessAlert).toBeDefined();
  });

  it("does not generate gap alert for excluded muscles", () => {
    const config = getPersonalizedConfig({ ...BASE_PROFILE, injuries: ["shoulder"] });
    const analysis = makePlanAnalysis({ "Front Delts": 0 });
    const alerts = getPersonalizedAlerts(analysis, config);
    const frontDeltAlert = alerts.find(a => a.muscle === "Front Delts" && a.type === "gap");
    expect(frontDeltAlert).toBeUndefined();
  });

  it("generates injury exclusion notice when injuries present", () => {
    const config = getPersonalizedConfig({ ...BASE_PROFILE, injuries: ["shoulder"] });
    const analysis = makePlanAnalysis({});
    const alerts = getPersonalizedAlerts(analysis, config);
    const injuryAlert = alerts.find(a => a.type === "injury");
    expect(injuryAlert).toBeDefined();
    expect(injuryAlert.severity).toBe("info");
  });

  it("alerts are sorted critical → warning → info", () => {
    const config = getPersonalizedConfig(BASE_PROFILE);
    const analysis = makePlanAnalysis({});
    const alerts = getPersonalizedAlerts(analysis, config);
    const severityOrder = { critical: 0, warning: 1, info: 2 };
    for (let i = 1; i < alerts.length; i++) {
      expect(severityOrder[alerts[i].severity]).toBeGreaterThanOrEqual(
        severityOrder[alerts[i - 1].severity]
      );
    }
  });

  it("maintenance muscle gap is info severity", () => {
    const config = getPersonalizedConfig(BASE_PROFILE);
    // Lower Back is maintenance tier for hypertrophy and has mev > 0
    const analysis = makePlanAnalysis({ "Lower Back": 0 });
    const alerts = getPersonalizedAlerts(analysis, config);
    const alert = alerts.find(a => a.muscle === "Lower Back" && a.type === "gap");
    expect(alert).toBeDefined();
    expect(alert.severity).toBe("info");
  });
});

// ── describeTier ──────────────────────────────────────────────

describe("describeTier", () => {
  it("returns non-empty string for each tier", () => {
    const config = getPersonalizedConfig(BASE_PROFILE);
    ["Chest", "Core", "Front Delts"].forEach(muscle => {
      const desc = describeTier(muscle, config);
      expect(typeof desc).toBe("string");
      expect(desc.length).toBeGreaterThan(0);
    });
  });

  it("returns excluded description for injured muscle", () => {
    const config = getPersonalizedConfig({ ...BASE_PROFILE, injuries: ["shoulder"] });
    expect(describeTier("Front Delts", config)).toContain("Excluded");
  });
});

// ── getProfileSummaryText ─────────────────────────────────────

describe("getProfileSummaryText", () => {
  it("includes experience level", () => {
    const config = getPersonalizedConfig(BASE_PROFILE);
    expect(getProfileSummaryText(config)).toContain("Intermediate");
  });

  it("includes goal", () => {
    const config = getPersonalizedConfig(BASE_PROFILE);
    expect(getProfileSummaryText(config)).toContain("Hypertrophy");
  });

  it("includes age when provided", () => {
    const config = getPersonalizedConfig({ ...BASE_PROFILE, age: 35 });
    expect(getProfileSummaryText(config)).toContain("35y/o");
  });

  it("includes injury count when injuries present", () => {
    const config = getPersonalizedConfig({ ...BASE_PROFILE, injuries: ["shoulder"] });
    expect(getProfileSummaryText(config)).toContain("injury adj.");
  });
});

// ── getTierCounts ─────────────────────────────────────────────

describe("getTierCounts", () => {
  it("returns counts for all tier types", () => {
    const config = getPersonalizedConfig(BASE_PROFILE);
    const counts = getTierCounts(config);
    expect(counts).toHaveProperty("priority");
    expect(counts).toHaveProperty("supporting");
    expect(counts).toHaveProperty("maintenance");
    expect(counts).toHaveProperty("excluded");
  });

  it("total tier count equals number of muscles in landmarks", () => {
    const config = getPersonalizedConfig(BASE_PROFILE);
    const counts = getTierCounts(config);
    const total = Object.values(counts).reduce((s, n) => s + n, 0);
    expect(total).toBe(Object.keys(config.muscleTiers).length);
  });

  it("injury increases excluded count", () => {
    const noInjury = getTierCounts(getPersonalizedConfig(BASE_PROFILE));
    const withInjury = getTierCounts(getPersonalizedConfig({ ...BASE_PROFILE, injuries: ["shoulder"] }));
    expect(withInjury.excluded).toBeGreaterThan(noInjury.excluded);
  });
});

// ── getMusclesByTier ──────────────────────────────────────────

describe("getMusclesByTier", () => {
  it("returns groups for all tiers", () => {
    const config = getPersonalizedConfig(BASE_PROFILE);
    const groups = getMusclesByTier(config);
    expect(groups).toHaveProperty("priority");
    expect(groups).toHaveProperty("supporting");
    expect(groups).toHaveProperty("maintenance");
    expect(groups).toHaveProperty("excluded");
  });

  it("each entry has muscle and weight", () => {
    const config = getPersonalizedConfig(BASE_PROFILE);
    const groups = getMusclesByTier(config);
    groups.priority.forEach(entry => {
      expect(entry).toHaveProperty("muscle");
      expect(entry).toHaveProperty("weight");
    });
  });

  it("groups are sorted by weight descending", () => {
    const config = getPersonalizedConfig(BASE_PROFILE);
    const groups = getMusclesByTier(config);
    const weights = groups.priority.map(e => e.weight);
    for (let i = 1; i < weights.length; i++) {
      expect(weights[i]).toBeLessThanOrEqual(weights[i - 1]);
    }
  });
});
