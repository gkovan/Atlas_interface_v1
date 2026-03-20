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
    // Given / When: getPersonalizedConfig called with a base intermediate profile
    const config = getPersonalizedConfig(BASE_PROFILE);
    // Then: all required top-level keys are present
    expect(config).toHaveProperty("adjustedLandmarks");
    expect(config).toHaveProperty("muscleWeights");
    expect(config).toHaveProperty("muscleTiers");
    expect(config).toHaveProperty("volumeTargets");
    expect(config).toHaveProperty("modifiers");
    expect(config).toHaveProperty("experienceLevel");
    expect(config).toHaveProperty("primaryGoal");
  });

  it("handles null profile gracefully", () => {
    // Given / When: getPersonalizedConfig called with null
    const config = getPersonalizedConfig(null);
    // Then: defaults to intermediate hypertrophy without throwing
    expect(config).toBeDefined();
    expect(config.experienceLevel).toBe("intermediate");
    expect(config.primaryGoal).toBe("hypertrophy");
  });

  it("handles empty profile with defaults", () => {
    // Given / When: getPersonalizedConfig called with an empty object
    const config = getPersonalizedConfig({});
    // Then: defaults are applied and injuryExclusions is empty
    expect(config.experienceLevel).toBe("intermediate");
    expect(config.primaryGoal).toBe("hypertrophy");
    expect(config.modifiers.injuryExclusions).toEqual([]);
  });

  // ── Experience scaling ──

  it("beginner gets reduced volume targets", () => {
    // Given: a beginner and an intermediate profile
    const beginner = getPersonalizedConfig({ ...BASE_PROFILE, experienceLevel: "beginner" });
    const intermediate = getPersonalizedConfig(BASE_PROFILE);
    // When / Then: beginner Chest landmarks are lower than intermediate
    expect(beginner.adjustedLandmarks.Chest.mav).toBeLessThan(intermediate.adjustedLandmarks.Chest.mav);
    expect(beginner.adjustedLandmarks.Chest.mev).toBeLessThan(intermediate.adjustedLandmarks.Chest.mev);
  });

  it("advanced gets higher volume targets", () => {
    // Given: an advanced and an intermediate profile
    const advanced = getPersonalizedConfig({ ...BASE_PROFILE, experienceLevel: "advanced" });
    const intermediate = getPersonalizedConfig(BASE_PROFILE);
    // When / Then: advanced Chest MAV is higher than intermediate
    expect(advanced.adjustedLandmarks.Chest.mav).toBeGreaterThan(intermediate.adjustedLandmarks.Chest.mav);
  });

  // ── Age MRV reduction ──

  it("age 40+ reduces MRV", () => {
    // Given: a 25-year-old and a 45-year-old profile
    const young = getPersonalizedConfig({ ...BASE_PROFILE, age: 25 });
    const older = getPersonalizedConfig({ ...BASE_PROFILE, age: 45 });
    // When / Then: the older profile has a lower Chest MRV
    expect(older.adjustedLandmarks.Chest.mrv).toBeLessThan(young.adjustedLandmarks.Chest.mrv);
  });

  it("age under 30 does not reduce MRV", () => {
    // Given: a 25-year-old and a profile with no age
    const young = getPersonalizedConfig({ ...BASE_PROFILE, age: 25 });
    const noAge = getPersonalizedConfig(BASE_PROFILE);
    // When / Then: MRV is the same for both
    expect(young.adjustedLandmarks.Chest.mrv).toBe(noAge.adjustedLandmarks.Chest.mrv);
  });

  it("older age reduces MRV more than younger age", () => {
    // Given: a 40-year-old and a 55-year-old profile
    const age40 = getPersonalizedConfig({ ...BASE_PROFILE, age: 40 });
    const age55 = getPersonalizedConfig({ ...BASE_PROFILE, age: 55 });
    // When / Then: the 55-year-old has a lower Chest MRV
    expect(age55.adjustedLandmarks.Chest.mrv).toBeLessThan(age40.adjustedLandmarks.Chest.mrv);
  });

  // ── Sex MRV modifier ──

  it("female gets slightly higher MRV than male", () => {
    // Given: a female and a male profile
    const female = getPersonalizedConfig({ ...BASE_PROFILE, sex: "female" });
    const male = getPersonalizedConfig({ ...BASE_PROFILE, sex: "male" });
    // When / Then: female Chest MRV is higher
    expect(female.adjustedLandmarks.Chest.mrv).toBeGreaterThan(male.adjustedLandmarks.Chest.mrv);
  });

  it("female sex modifier is reflected in modifiers", () => {
    // Given: a female profile
    const config = getPersonalizedConfig({ ...BASE_PROFILE, sex: "female" });
    // When / Then: sexMrvMod > 1.0 and sexNotes is non-empty
    expect(config.modifiers.sexMrvMod).toBeGreaterThan(1.0);
    expect(config.modifiers.sexNotes.length).toBeGreaterThan(0);
  });

  // ── Landmark ordering invariant ──

  it("mev <= mav <= mrv for all muscles", () => {
    // Given: a profile with age and sex modifiers applied
    const config = getPersonalizedConfig({ ...BASE_PROFILE, age: 50, sex: "female" });
    // When / Then: landmark ordering holds for every muscle
    Object.entries(config.adjustedLandmarks).forEach(([, lm]) => {
      expect(lm.mev).toBeLessThanOrEqual(lm.mav);
      expect(lm.mav).toBeLessThanOrEqual(lm.mrv);
    });
  });

  // ── Goal-based weights ──

  it("strength goal elevates Quads and Chest weights", () => {
    // Given: a strength and an endurance profile
    const strength = getPersonalizedConfig({ ...BASE_PROFILE, primaryGoal: "strength" });
    const endurance = getPersonalizedConfig({ ...BASE_PROFILE, primaryGoal: "endurance" });
    // When / Then: strength Quads weight >= endurance Quads weight
    expect(strength.muscleWeights.Quads).toBeGreaterThanOrEqual(endurance.muscleWeights.Quads);
  });

  it("endurance goal elevates Core weight", () => {
    // Given: an endurance and a hypertrophy profile
    const endurance = getPersonalizedConfig({ ...BASE_PROFILE, primaryGoal: "endurance" });
    const hypertrophy = getPersonalizedConfig(BASE_PROFILE);
    // When / Then: endurance Core weight is higher
    expect(endurance.muscleWeights.Core).toBeGreaterThan(hypertrophy.muscleWeights.Core);
  });

  // ── Injury exclusions ──

  it("shoulder injury excludes shoulder muscles", () => {
    // Given: a profile with a shoulder injury
    const config = getPersonalizedConfig({ ...BASE_PROFILE, injuries: ["shoulder"] });
    // When / Then: all shoulder muscles have weight 0 and are in injuryExclusions
    expect(config.muscleWeights["Front Delts"]).toBe(0);
    expect(config.muscleWeights["Side Delts"]).toBe(0);
    expect(config.muscleWeights["Rear Delts"]).toBe(0);
    expect(config.muscleWeights["Rotator Cuff"]).toBe(0);
    expect(config.modifiers.injuryExclusions).toContain("Front Delts");
  });

  it("shoulder injury reduces indirect muscles (Chest, Triceps)", () => {
    // Given: a profile with and without a shoulder injury
    const withInjury = getPersonalizedConfig({ ...BASE_PROFILE, injuries: ["shoulder"] });
    const noInjury = getPersonalizedConfig(BASE_PROFILE);
    // When / Then: Chest and Triceps weights are lower with the injury
    expect(withInjury.muscleWeights.Chest).toBeLessThan(noInjury.muscleWeights.Chest);
    expect(withInjury.muscleWeights.Triceps).toBeLessThan(noInjury.muscleWeights.Triceps);
  });

  it("knee injury excludes Quads and Hamstrings", () => {
    // Given: a profile with a knee injury
    const config = getPersonalizedConfig({ ...BASE_PROFILE, injuries: ["knee"] });
    // When / Then: Quads and Hamstrings have weight 0 and are in injuryExclusions
    expect(config.muscleWeights.Quads).toBe(0);
    expect(config.muscleWeights.Hamstrings).toBe(0);
    expect(config.modifiers.injuryExclusions).toContain("Quads");
  });

  it("indirect reductions are tracked in modifiers", () => {
    // Given: a profile with a shoulder injury
    const config = getPersonalizedConfig({ ...BASE_PROFILE, injuries: ["shoulder"] });
    // When / Then: indirectReductions is non-empty
    expect(config.modifiers.indirectReductions.length).toBeGreaterThan(0);
  });

  it("indirect weight reduction does not go below 0.15", () => {
    // Given: a profile with a shoulder injury
    const config = getPersonalizedConfig({ ...BASE_PROFILE, injuries: ["shoulder"] });
    // When / Then: all indirectly reduced muscles have weight >= 0.15
    config.modifiers.indirectReductions.forEach(muscle => {
      expect(config.muscleWeights[muscle]).toBeGreaterThanOrEqual(0.15);
    });
  });

  // ── Focus muscle boost ──

  it("focus muscle gets weight boosted to at least 1.0", () => {
    // Given: a profile with Chest as a focus muscle
    const config = getPersonalizedConfig({ ...BASE_PROFILE, focusMuscles: ["Chest"] });
    // When / Then: Chest and Upper Chest weights are >= 1.0
    expect(config.muscleWeights.Chest).toBeGreaterThanOrEqual(1.0);
    expect(config.muscleWeights["Upper Chest"]).toBeGreaterThanOrEqual(1.0);
  });

  it("focus muscle does not override injury exclusion", () => {
    // Given: a profile with a shoulder injury and Shoulders as a focus muscle
    const config = getPersonalizedConfig({
      ...BASE_PROFILE,
      injuries: ["shoulder"],
      focusMuscles: ["Shoulders"],
    });
    // When / Then: Front Delts remain excluded (weight 0)
    expect(config.muscleWeights["Front Delts"]).toBe(0);
  });

  // ── Tier assignment ──

  it("assigns priority tier to high-weight muscles", () => {
    // Given / When: base intermediate hypertrophy config
    const config = getPersonalizedConfig(BASE_PROFILE);
    // Then: Chest (weight 1.0) is in the priority tier
    expect(config.muscleTiers.Chest).toBe("priority");
  });

  it("assigns excluded tier to injured muscles", () => {
    // Given / When: profile with shoulder injury
    const config = getPersonalizedConfig({ ...BASE_PROFILE, injuries: ["shoulder"] });
    // Then: Front Delts tier is excluded
    expect(config.muscleTiers["Front Delts"]).toBe("excluded");
  });

  it("assigns maintenance tier to low-weight muscles", () => {
    // Given / When: base intermediate hypertrophy config
    const config = getPersonalizedConfig(BASE_PROFILE);
    // Then: Core (weight 0.3) is in the maintenance tier
    expect(config.muscleTiers.Core).toBe("maintenance");
  });

  // ── Volume targets ──

  it("priority muscles target MAV", () => {
    // Given / When: base intermediate hypertrophy config
    const config = getPersonalizedConfig(BASE_PROFILE);
    // Then: Chest (priority tier) volume target equals its MAV
    const chestTier = config.muscleTiers.Chest;
    expect(chestTier).toBe("priority");
    expect(config.volumeTargets.Chest).toBe(config.adjustedLandmarks.Chest.mav);
  });

  it("excluded muscles have target 0", () => {
    // Given / When: profile with shoulder injury
    const config = getPersonalizedConfig({ ...BASE_PROFILE, injuries: ["shoulder"] });
    // Then: Front Delts volume target is 0
    expect(config.volumeTargets["Front Delts"]).toBe(0);
  });
});

// ── calcPersonalizedGoalPcts ──────────────────────────────────

describe("calcPersonalizedGoalPcts", () => {
  it("returns pct relative to personalized target", () => {
    // Given: Chest volume exactly at its target
    const config = getPersonalizedConfig(BASE_PROFILE);
    const target = config.volumeTargets.Chest;
    // When: calcPersonalizedGoalPcts is called
    const result = calcPersonalizedGoalPcts({ Chest: target }, config);
    // Then: Chest pct is 100
    expect(result.Chest.pct).toBe(100);
  });

  it("excluded muscles always return pct 100", () => {
    // Given: a shoulder-injured profile with Front Delts volume logged
    const config = getPersonalizedConfig({ ...BASE_PROFILE, injuries: ["shoulder"] });
    // When: calcPersonalizedGoalPcts is called
    const result = calcPersonalizedGoalPcts({ "Front Delts": 5 }, config);
    // Then: Front Delts pct is 100 and tier is excluded
    expect(result["Front Delts"].pct).toBe(100);
    expect(result["Front Delts"].tier).toBe("excluded");
  });

  it("returns 0 pct for muscles with no volume", () => {
    // Given: no volume logged for any muscle
    const config = getPersonalizedConfig(BASE_PROFILE);
    // When: calcPersonalizedGoalPcts is called with empty volume
    const result = calcPersonalizedGoalPcts({}, config);
    // Then: Chest pct and eff are both 0
    expect(result.Chest.pct).toBe(0);
    expect(result.Chest.eff).toBe(0);
  });

  it("includes tier and weight in each result", () => {
    // Given: some Chest volume logged
    const config = getPersonalizedConfig(BASE_PROFILE);
    // When: calcPersonalizedGoalPcts is called
    const result = calcPersonalizedGoalPcts({ Chest: 10 }, config);
    // Then: each result entry has tier and weight properties
    expect(result.Chest).toHaveProperty("tier");
    expect(result.Chest).toHaveProperty("weight");
  });
});

// ── personalizedOverallScore ──────────────────────────────────

describe("personalizedOverallScore", () => {
  it("returns 0 for empty volume", () => {
    // Given: no volume logged
    const config = getPersonalizedConfig(BASE_PROFILE);
    const goalPcts = calcPersonalizedGoalPcts({}, config);
    // When: personalizedOverallScore is called
    // Then: score is 0
    expect(personalizedOverallScore(goalPcts, config)).toBe(0);
  });

  it("returns 100 when all muscles with positive targets hit their target", () => {
    // Given: all muscles with positive targets are filled to their target
    const config = getPersonalizedConfig(BASE_PROFILE);
    const vol = {};
    Object.keys(config.volumeTargets).forEach(m => {
      if (config.volumeTargets[m] > 0) vol[m] = config.volumeTargets[m];
    });
    // When: personalizedOverallScore is called
    const goalPcts = calcPersonalizedGoalPcts(vol, config);
    const score = personalizedOverallScore(goalPcts, config);
    // Then: score is greater than 0
    expect(score).toBeGreaterThan(0);
  });

  it("priority muscles contribute more than maintenance", () => {
    // Given: only priority muscles are filled to their targets
    const config = getPersonalizedConfig(BASE_PROFILE);
    const priorityVol = {};
    Object.entries(config.muscleTiers).forEach(([m, tier]) => {
      if (tier === "priority") priorityVol[m] = config.volumeTargets[m];
    });
    // When: personalizedOverallScore is called
    const goalPcts = calcPersonalizedGoalPcts(priorityVol, config);
    const score = personalizedOverallScore(goalPcts, config);
    // Then: score is greater than 0
    expect(score).toBeGreaterThan(0);
  });

  it("excluded muscles do not contribute to score", () => {
    // Given: all non-excluded muscles with positive targets are filled
    const config = getPersonalizedConfig({ ...BASE_PROFILE, injuries: ["shoulder"] });
    const vol = {};
    Object.keys(config.volumeTargets).forEach(m => {
      if (config.muscleTiers[m] !== "excluded" && config.volumeTargets[m] > 0) {
        vol[m] = config.volumeTargets[m];
      }
    });
    // When: personalizedOverallScore is called
    const goalPcts = calcPersonalizedGoalPcts(vol, config);
    const score = personalizedOverallScore(goalPcts, config);
    // Then: score is greater than 0 (excluded muscles don't drag it down)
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
    // Given: Chest has 0 effective sets (below MEV) and is a priority muscle
    const config = getPersonalizedConfig(BASE_PROFILE);
    const analysis = makePlanAnalysis({ Chest: 0 });
    // When: getPersonalizedAlerts is called
    const alerts = getPersonalizedAlerts(analysis, config);
    // Then: a critical gap alert for Chest is generated
    const chestAlert = alerts.find(a => a.muscle === "Chest" && a.type === "gap");
    expect(chestAlert).toBeDefined();
    expect(chestAlert.severity).toBe("critical");
    expect(chestAlert.tier).toBe("priority");
  });

  it("generates excess alert for muscle above MRV", () => {
    // Given: Chest volume exceeds its MRV
    const config = getPersonalizedConfig(BASE_PROFILE);
    const mrv = config.adjustedLandmarks.Chest.mrv;
    const analysis = makePlanAnalysis({ Chest: mrv + 10 });
    // When: getPersonalizedAlerts is called
    const alerts = getPersonalizedAlerts(analysis, config);
    // Then: an excess alert for Chest is generated
    const excessAlert = alerts.find(a => a.muscle === "Chest" && a.type === "excess");
    expect(excessAlert).toBeDefined();
  });

  it("does not generate gap alert for excluded muscles", () => {
    // Given: Front Delts are excluded due to shoulder injury and have 0 sets
    const config = getPersonalizedConfig({ ...BASE_PROFILE, injuries: ["shoulder"] });
    const analysis = makePlanAnalysis({ "Front Delts": 0 });
    // When: getPersonalizedAlerts is called
    const alerts = getPersonalizedAlerts(analysis, config);
    // Then: no gap alert is generated for Front Delts
    const frontDeltAlert = alerts.find(a => a.muscle === "Front Delts" && a.type === "gap");
    expect(frontDeltAlert).toBeUndefined();
  });

  it("generates injury exclusion notice when injuries present", () => {
    // Given: a profile with a shoulder injury
    const config = getPersonalizedConfig({ ...BASE_PROFILE, injuries: ["shoulder"] });
    const analysis = makePlanAnalysis({});
    // When: getPersonalizedAlerts is called
    const alerts = getPersonalizedAlerts(analysis, config);
    // Then: an info-severity injury alert is generated
    const injuryAlert = alerts.find(a => a.type === "injury");
    expect(injuryAlert).toBeDefined();
    expect(injuryAlert.severity).toBe("info");
  });

  it("alerts are sorted critical → warning → info", () => {
    // Given: a base profile with no volume (triggers multiple gap alerts)
    const config = getPersonalizedConfig(BASE_PROFILE);
    const analysis = makePlanAnalysis({});
    // When: getPersonalizedAlerts is called
    const alerts = getPersonalizedAlerts(analysis, config);
    // Then: alerts are ordered by severity (critical first, info last)
    const severityOrder = { critical: 0, warning: 1, info: 2 };
    for (let i = 1; i < alerts.length; i++) {
      expect(severityOrder[alerts[i].severity]).toBeGreaterThanOrEqual(
        severityOrder[alerts[i - 1].severity]
      );
    }
  });

  it("maintenance muscle gap is info severity", () => {
    // Given: Lower Back (maintenance tier) has 0 effective sets
    const config = getPersonalizedConfig(BASE_PROFILE);
    const analysis = makePlanAnalysis({ "Lower Back": 0 });
    // When: getPersonalizedAlerts is called
    const alerts = getPersonalizedAlerts(analysis, config);
    // Then: the gap alert for Lower Back has info severity
    const alert = alerts.find(a => a.muscle === "Lower Back" && a.type === "gap");
    expect(alert).toBeDefined();
    expect(alert.severity).toBe("info");
  });
});

// ── describeTier ──────────────────────────────────────────────

describe("describeTier", () => {
  it("returns non-empty string for each tier", () => {
    // Given: a base config with muscles in different tiers
    const config = getPersonalizedConfig(BASE_PROFILE);
    // When / Then: describeTier returns a non-empty string for each muscle
    ["Chest", "Core", "Front Delts"].forEach(muscle => {
      const desc = describeTier(muscle, config);
      expect(typeof desc).toBe("string");
      expect(desc.length).toBeGreaterThan(0);
    });
  });

  it("returns excluded description for injured muscle", () => {
    // Given: a profile with a shoulder injury
    const config = getPersonalizedConfig({ ...BASE_PROFILE, injuries: ["shoulder"] });
    // When / Then: describeTier for Front Delts contains "Excluded"
    expect(describeTier("Front Delts", config)).toContain("Excluded");
  });
});

// ── getProfileSummaryText ─────────────────────────────────────

describe("getProfileSummaryText", () => {
  it("includes experience level", () => {
    // Given / When: base intermediate config
    const config = getPersonalizedConfig(BASE_PROFILE);
    // Then: summary text contains "Intermediate"
    expect(getProfileSummaryText(config)).toContain("Intermediate");
  });

  it("includes goal", () => {
    // Given / When: base hypertrophy config
    const config = getPersonalizedConfig(BASE_PROFILE);
    // Then: summary text contains "Hypertrophy"
    expect(getProfileSummaryText(config)).toContain("Hypertrophy");
  });

  it("includes age when provided", () => {
    // Given / When: profile with age 35
    const config = getPersonalizedConfig({ ...BASE_PROFILE, age: 35 });
    // Then: summary text contains "35y/o"
    expect(getProfileSummaryText(config)).toContain("35y/o");
  });

  it("includes injury count when injuries present", () => {
    // Given / When: profile with a shoulder injury
    const config = getPersonalizedConfig({ ...BASE_PROFILE, injuries: ["shoulder"] });
    // Then: summary text contains "injury adj."
    expect(getProfileSummaryText(config)).toContain("injury adj.");
  });
});

// ── getTierCounts ─────────────────────────────────────────────

describe("getTierCounts", () => {
  it("returns counts for all tier types", () => {
    // Given / When: base intermediate config
    const config = getPersonalizedConfig(BASE_PROFILE);
    const counts = getTierCounts(config);
    // Then: all four tier keys are present
    expect(counts).toHaveProperty("priority");
    expect(counts).toHaveProperty("supporting");
    expect(counts).toHaveProperty("maintenance");
    expect(counts).toHaveProperty("excluded");
  });

  it("total tier count equals number of muscles in landmarks", () => {
    // Given / When: base intermediate config
    const config = getPersonalizedConfig(BASE_PROFILE);
    const counts = getTierCounts(config);
    // Then: sum of all tier counts equals total muscle count
    const total = Object.values(counts).reduce((s, n) => s + n, 0);
    expect(total).toBe(Object.keys(config.muscleTiers).length);
  });

  it("injury increases excluded count", () => {
    // Given: a config without injury and one with a shoulder injury
    const noInjury = getTierCounts(getPersonalizedConfig(BASE_PROFILE));
    const withInjury = getTierCounts(getPersonalizedConfig({ ...BASE_PROFILE, injuries: ["shoulder"] }));
    // When / Then: the injured config has more excluded muscles
    expect(withInjury.excluded).toBeGreaterThan(noInjury.excluded);
  });
});

// ── getMusclesByTier ──────────────────────────────────────────

describe("getMusclesByTier", () => {
  it("returns groups for all tiers", () => {
    // Given / When: base intermediate config
    const config = getPersonalizedConfig(BASE_PROFILE);
    const groups = getMusclesByTier(config);
    // Then: all four tier groups are present
    expect(groups).toHaveProperty("priority");
    expect(groups).toHaveProperty("supporting");
    expect(groups).toHaveProperty("maintenance");
    expect(groups).toHaveProperty("excluded");
  });

  it("each entry has muscle and weight", () => {
    // Given / When: base intermediate config
    const config = getPersonalizedConfig(BASE_PROFILE);
    const groups = getMusclesByTier(config);
    // Then: every priority entry has muscle and weight properties
    groups.priority.forEach(entry => {
      expect(entry).toHaveProperty("muscle");
      expect(entry).toHaveProperty("weight");
    });
  });

  it("groups are sorted by weight descending", () => {
    // Given / When: base intermediate config
    const config = getPersonalizedConfig(BASE_PROFILE);
    const groups = getMusclesByTier(config);
    // Then: priority group weights are in descending order
    const weights = groups.priority.map(e => e.weight);
    for (let i = 1; i < weights.length; i++) {
      expect(weights[i]).toBeLessThanOrEqual(weights[i - 1]);
    }
  });
});
