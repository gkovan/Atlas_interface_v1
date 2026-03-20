import { describe, it, expect } from "vitest";
import {
  createPlanId, clonePlan, ensurePlanId, buildMonthFromPlan,
  buildPlanFromPreset, buildPlanFromTemplate,
  redistributeTrainingDays, getGapSuggestions, calcBuilderWeeklyVol,
  shiftMissedWorkout, applyTimeOff, applyAllTimeOff, rankPlans,
} from "../plan-engine.js";
import { SPLIT_PRESETS } from "../../data/split-presets.js";
import { PLAN_TEMPLATES } from "../../data/plan-templates.js";

// ── Shared fixture ────────────────────────────────────────────

// Build a minimal 2-week monthData with known dates (Mon Jan 6 2025)
function makeMonthData() {
  const base = new Date(2025, 0, 6);
  const d = (offset) => new Date(base.getFullYear(), base.getMonth(), base.getDate() + offset);
  return [
    {
      weekNum: 1, label: "Week 1",
      days: [
        { dayNum: 1,  workoutId: "wk1",  date: d(0),  label: "Push A", isRest: false, exercises: [{ exercise_id: "barbell_bench_press", sets: [{ r: 10, w: 135 }] }] },
        { dayNum: 2,  workoutId: null,   date: d(1),  label: "Rest",   isRest: true,  exercises: [] },
        { dayNum: 3,  workoutId: "wk3",  date: d(2),  label: "Pull A", isRest: false, exercises: [{ exercise_id: "barbell_row",          sets: [{ r: 10, w: 135 }] }] },
        { dayNum: 4,  workoutId: null,   date: d(3),  label: "Rest",   isRest: true,  exercises: [] },
        { dayNum: 5,  workoutId: "wk5",  date: d(4),  label: "Legs A", isRest: false, exercises: [{ exercise_id: "barbell_back_squat",   sets: [{ r: 8,  w: 185 }] }] },
        { dayNum: 6,  workoutId: null,   date: d(5),  label: "Rest",   isRest: true,  exercises: [] },
        { dayNum: 7,  workoutId: null,   date: d(6),  label: "Rest",   isRest: true,  exercises: [] },
      ],
    },
    {
      weekNum: 2, label: "Week 2",
      days: [
        { dayNum: 8,  workoutId: "wk8",  date: d(7),  label: "Push B", isRest: false, exercises: [{ exercise_id: "dumbbell_bench_press", sets: [{ r: 10, w: 60  }] }] },
        { dayNum: 9,  workoutId: null,   date: d(8),  label: "Rest",   isRest: true,  exercises: [] },
        { dayNum: 10, workoutId: "wk10", date: d(9),  label: "Pull B", isRest: false, exercises: [{ exercise_id: "lat_pulldown",          sets: [{ r: 10, w: 120 }] }] },
        { dayNum: 11, workoutId: null,   date: d(10), label: "Rest",   isRest: true,  exercises: [] },
        { dayNum: 12, workoutId: "wk12", date: d(11), label: "Legs B", isRest: false, exercises: [{ exercise_id: "leg_press",             sets: [{ r: 12, w: 200 }] }] },
        { dayNum: 13, workoutId: null,   date: d(12), label: "Rest",   isRest: true,  exercises: [] },
        { dayNum: 14, workoutId: null,   date: d(13), label: "Rest",   isRest: true,  exercises: [] },
      ],
    },
  ];
}

// ── createPlanId ──────────────────────────────────────────────

describe("createPlanId", () => {
  it("generates unique IDs", () => {
    // Given: two separate calls to createPlanId
    const id1 = createPlanId();
    const id2 = createPlanId();
    // When / Then: each ID is unique and prefixed with "plan_"
    expect(id1).not.toBe(id2);
    expect(id1).toMatch(/^plan_/);
  });
});

// ── clonePlan ─────────────────────────────────────────────────

describe("clonePlan", () => {
  it("creates a deep copy", () => {
    // Given: a plan with a nested weekTemplate
    const plan = { weeks: 4, weekTemplate: [{ label: "Push A", exercises: ["bench"] }] };
    // When: clonePlan is called and the clone is mutated
    const clone = clonePlan(plan);
    clone.weekTemplate[0].label = "changed";
    // Then: the original plan is unaffected
    expect(plan.weekTemplate[0].label).toBe("Push A");
  });
});

// ── ensurePlanId ──────────────────────────────────────────────

describe("ensurePlanId", () => {
  it("adds planId if missing", () => {
    // Given: a plan without a planId
    const plan = { weeks: 4 };
    // When: ensurePlanId is called
    const result = ensurePlanId(plan);
    // Then: a new planId is generated
    expect(result.planId).toMatch(/^plan_/);
  });

  it("preserves existing planId", () => {
    // Given: a plan that already has a planId
    const plan = { planId: "existing_123", weeks: 4 };
    // When: ensurePlanId is called
    // Then: the existing planId is unchanged
    expect(ensurePlanId(plan).planId).toBe("existing_123");
  });

  it("returns null/undefined input as-is", () => {
    // Given: null or undefined input
    // When: ensurePlanId is called
    // Then: the same falsy value is returned without throwing
    expect(ensurePlanId(null)).toBeNull();
    expect(ensurePlanId(undefined)).toBeUndefined();
  });
});

// ── buildPlanFromPreset ───────────────────────────────────────

describe("buildPlanFromPreset", () => {
  it("builds a valid PPL plan", () => {
    // Given: the "ppl" preset key
    // When: buildPlanFromPreset is called
    const plan = buildPlanFromPreset("ppl");
    // Then: the plan has the correct shape and metadata
    expect(plan).not.toBeNull();
    expect(plan.splitKey).toBe("ppl");
    expect(plan.splitName).toBe("Push / Pull / Legs");
    expect(plan.weekTemplate).toHaveLength(7);
    expect(plan.planId).toMatch(/^plan_/);
    expect(plan.weeks).toBe(4);
    expect(plan.progressRate).toBe(2.5);
  });

  it("builds an upper/lower plan", () => {
    // Given: the "upper_lower" preset key
    // When: buildPlanFromPreset is called
    const plan = buildPlanFromPreset("upper_lower");
    // Then: splitKey and weekTemplate length are correct
    expect(plan.splitKey).toBe("upper_lower");
    expect(plan.weekTemplate).toHaveLength(7);
  });

  it("builds a full body plan", () => {
    // Given: the "full_body" preset key
    // When: buildPlanFromPreset is called
    // Then: splitKey is set correctly
    expect(buildPlanFromPreset("full_body").splitKey).toBe("full_body");
  });

  it("returns null for unknown preset", () => {
    // Given: a preset key that does not exist
    // When: buildPlanFromPreset is called
    // Then: null is returned
    expect(buildPlanFromPreset("nonexistent")).toBeNull();
  });

  it("populates trainingSequence excluding rest days", () => {
    // Given: the PPL preset
    // When: buildPlanFromPreset is called
    const plan = buildPlanFromPreset("ppl");
    // Then: trainingSequence contains only non-rest days
    expect(plan.trainingSequence.length).toBeGreaterThan(0);
    plan.trainingSequence.forEach(d => expect(d.isRest).toBeFalsy());
  });

  it("exercise entries have id and setDetails", () => {
    // Given: the PPL preset
    // When: buildPlanFromPreset is called
    const plan = buildPlanFromPreset("ppl");
    const trainingDay = plan.weekTemplate.find(d => !d.isRest);
    // Then: every exercise entry has an id and a setDetails array
    trainingDay.exercises.forEach(ex => {
      expect(ex.id).toBeDefined();
      expect(ex.setDetails).toBeDefined();
      expect(Array.isArray(ex.setDetails)).toBe(true);
    });
  });
});

// ── buildPlanFromTemplate ─────────────────────────────────────

describe("buildPlanFromTemplate", () => {
  it("builds from a custom template", () => {
    // Given: a minimal custom template object
    const template = {
      key: "test",
      name: "Test Split",
      weekTemplate: [
        { label: "Day A", exercises: ["barbell_bench_press"], isRest: false },
        { label: "Rest",  exercises: [],                      isRest: true  },
      ],
    };
    // When: buildPlanFromTemplate is called
    const plan = buildPlanFromTemplate(template);
    // Then: the plan reflects the template's key, name, and training days
    expect(plan.splitKey).toBe("test");
    expect(plan.splitName).toBe("Test Split");
    expect(plan.trainingSequence).toHaveLength(1);
  });
});

// ── buildMonthFromPlan ────────────────────────────────────────

describe("buildMonthFromPlan", () => {
  it("generates correct number of weeks", () => {
    // Given: a PPL plan with 4 weeks
    const plan = buildPlanFromPreset("ppl");
    // When: buildMonthFromPlan is called
    const month = buildMonthFromPlan(plan);
    // Then: 4 week objects are returned
    expect(month).toHaveLength(4);
  });

  it("each week has 7 days matching weekTemplate", () => {
    // Given: a PPL plan
    const plan = buildPlanFromPreset("ppl");
    // When: buildMonthFromPlan is called
    const month = buildMonthFromPlan(plan);
    // Then: every week contains exactly 7 days
    month.forEach(week => expect(week.days).toHaveLength(7));
  });

  it("labels last week as taper when > 2 weeks", () => {
    // Given: a 4-week PPL plan
    const plan = buildPlanFromPreset("ppl");
    // When: buildMonthFromPlan is called
    const month = buildMonthFromPlan(plan);
    // Then: the final week label contains "Taper"
    expect(month[3].label).toContain("Taper");
  });

  it("applies progressive overload to weights", () => {
    // Given: a PPL plan with a 2.5% progress rate
    const plan = buildPlanFromPreset("ppl");
    // When: buildMonthFromPlan is called
    const month = buildMonthFromPlan(plan);
    const w1 = month[0].days[0].exercises[0].sets[0].w;
    const w2 = month[1].days[0].exercises[0].sets[0].w;
    // Then: week 2 weights are >= week 1 weights
    expect(w2).toBeGreaterThanOrEqual(w1);
  });

  it("rest days have no exercises", () => {
    // Given: a PPL plan
    const plan = buildPlanFromPreset("ppl");
    // When: buildMonthFromPlan is called
    const month = buildMonthFromPlan(plan);
    // Then: every rest day has an empty exercises array
    month.forEach(week => {
      week.days.forEach(day => {
        if (day.isRest) expect(day.exercises).toHaveLength(0);
      });
    });
  });

  it("accepts a startDate string", () => {
    // Given: a PPL plan with an explicit ISO startDate
    const plan = { ...buildPlanFromPreset("ppl"), startDate: "2025-01-06" };
    // When: buildMonthFromPlan is called
    const month = buildMonthFromPlan(plan);
    // Then: the first day's date falls in 2025
    expect(month[0].days[0].date.getFullYear()).toBe(2025);
  });
});

// ── redistributeTrainingDays ──────────────────────────────────

describe("redistributeTrainingDays", () => {
  it("maps sequence onto training slots", () => {
    // Given: a PPL plan with a defined trainingSequence
    const plan = buildPlanFromPreset("ppl");
    // When: redistributeTrainingDays is called
    const rebuilt = redistributeTrainingDays(plan);
    // Then: the result has 7 slots and at least one rest day
    expect(rebuilt).toHaveLength(7);
    expect(rebuilt.filter(d => d.isRest).length).toBeGreaterThan(0);
  });
});

// ── getGapSuggestions ─────────────────────────────────────────

describe("getGapSuggestions", () => {
  it("returns exercise suggestions for gaps", () => {
    // Given: a template that only trains Chest
    const weekTemplate = [
      { label: "Chest Only", isRest: false, exercises: [{ id: "barbell_bench_press", setDetails: [{ reps: 10, weight: 100 }] }] },
    ];
    // When: getGapSuggestions is called
    const suggestions = getGapSuggestions(weekTemplate, 3);
    // Then: suggestions are returned for undertrained muscle groups
    expect(Array.isArray(suggestions)).toBe(true);
    expect(suggestions.length).toBeGreaterThan(0);
  });

  it("returns an array for an empty template", () => {
    // Given: an empty week template
    // When: getGapSuggestions is called
    const result = getGapSuggestions([], 3);
    // Then: an array is always returned (may or may not be empty)
    expect(Array.isArray(result)).toBe(true);
  });
});

// ── calcBuilderWeeklyVol ──────────────────────────────────────

describe("calcBuilderWeeklyVol", () => {
  it("calculates weekly volume per muscle", () => {
    // Given: a PPL weekTemplate with push, pull, and leg days
    const plan = buildPlanFromPreset("ppl");
    // When: calcBuilderWeeklyVol is called
    const vol = calcBuilderWeeklyVol(plan.weekTemplate);
    // Then: major muscle groups have non-zero volume
    expect(vol.Chest).toBeGreaterThan(0);
    expect(vol.Quads).toBeGreaterThan(0);
  });

  it("returns empty for all-rest template", () => {
    // Given: a template with only rest days
    // When: calcBuilderWeeklyVol is called
    const vol = calcBuilderWeeklyVol([{ isRest: true, exercises: [] }]);
    // Then: no muscle volume is recorded
    expect(Object.keys(vol)).toHaveLength(0);
  });
});

// ── shiftMissedWorkout ────────────────────────────────────────

describe("shiftMissedWorkout", () => {
  it("marks missed day as rest", () => {
    // Given: a 2-week monthData where Push A (week 0, day 0) was missed
    const monthData = makeMonthData();
    // When: shiftMissedWorkout is called for that slot
    const { monthData: updated } = shiftMissedWorkout(monthData, 0, 0);
    // Then: the missed slot becomes a rest day flagged as wasSkipped
    expect(updated[0].days[0].isRest).toBe(true);
    expect(updated[0].days[0].label).toBe("Rest");
    expect(updated[0].days[0].wasSkipped).toBe(true);
  });

  it("shifts subsequent workout content forward by one slot", () => {
    // Given: Push A is missed (week 0, day 0)
    const monthData = makeMonthData();
    // When: shiftMissedWorkout is called
    const { monthData: updated } = shiftMissedWorkout(monthData, 0, 0);
    // Then: Push A content shifts linearly to the next slot (day index 1)
    expect(updated[0].days[1].label).toBe("Push A");
  });

  it("workoutId follows the content, not the slot", () => {
    // Given: Push A (workoutId "wk1") is missed
    const monthData = makeMonthData();
    // When: shiftMissedWorkout is called
    const { monthData: updated } = shiftMissedWorkout(monthData, 0, 0);
    // Then: workoutId "wk1" moves with the Push A content to day index 1
    expect(updated[0].days[1].workoutId).toBe("wk1");
  });

  it("returns shiftedCount > 0", () => {
    // Given: a training day is missed
    const monthData = makeMonthData();
    // When: shiftMissedWorkout is called
    const { shiftedCount } = shiftMissedWorkout(monthData, 0, 0);
    // Then: at least one subsequent slot was shifted
    expect(shiftedCount).toBeGreaterThan(0);
  });

  it("does not mutate original monthData", () => {
    // Given: a monthData snapshot
    const monthData = makeMonthData();
    const originalLabel = monthData[0].days[0].label;
    // When: shiftMissedWorkout is called
    shiftMissedWorkout(monthData, 0, 0);
    // Then: the original array is unchanged
    expect(monthData[0].days[0].label).toBe(originalLabel);
  });

  it("returns unchanged data when the targeted day is a rest day", () => {
    // Given: day index 1 is already a rest day
    const monthData = makeMonthData();
    // When: shiftMissedWorkout is called on a rest slot
    const { monthData: updated, shiftedCount } = shiftMissedWorkout(monthData, 0, 1);
    // Then: nothing shifts and shiftedCount is 0
    expect(shiftedCount).toBe(0);
    expect(updated[0].days[1].isRest).toBe(true);
  });
});

// ── applyTimeOff ──────────────────────────────────────────────

describe("applyTimeOff", () => {
  it("marks training days in range as rest", () => {
    // Given: a time-off range covering Push A (Jan 6) and Pull A (Jan 8)
    const monthData = makeMonthData();
    const from = new Date(2025, 0, 6);
    const to   = new Date(2025, 0, 8);
    // When: applyTimeOff is called
    const updated = applyTimeOff(monthData, from, to);
    // Then: both training days in the range become "Rest (Time Off)"
    expect(updated[0].days[0].isRest).toBe(true);
    expect(updated[0].days[0].label).toContain("Time Off");
    expect(updated[0].days[2].isRest).toBe(true);
  });

  it("does not affect days outside the range", () => {
    // Given: a time-off range covering only Push A (Jan 6)
    const monthData = makeMonthData();
    const from = new Date(2025, 0, 6);
    const to   = new Date(2025, 0, 6);
    // When: applyTimeOff is called
    const updated = applyTimeOff(monthData, from, to);
    // Then: Legs A (day index 4) is unaffected
    expect(updated[0].days[4].isRest).toBe(false);
    expect(updated[0].days[4].label).toBe("Legs A");
  });

  it("returns unchanged data when no training days fall in range", () => {
    // Given: a range covering only a rest day (Jan 7)
    const monthData = makeMonthData();
    // When: applyTimeOff is called
    const updated = applyTimeOff(monthData, new Date(2025, 0, 7), new Date(2025, 0, 7));
    // Then: Push A (day index 0) remains a training day
    expect(updated[0].days[0].isRest).toBe(false);
  });

  it("does not mutate original monthData", () => {
    // Given: a monthData snapshot
    const monthData = makeMonthData();
    // When: applyTimeOff is called
    applyTimeOff(monthData, new Date(2025, 0, 6), new Date(2025, 0, 6));
    // Then: the original array is unchanged
    expect(monthData[0].days[0].isRest).toBe(false);
  });
});

// ── applyAllTimeOff ───────────────────────────────────────────

describe("applyAllTimeOff", () => {
  it("applies multiple ranges in order", () => {
    // Given: two separate time-off ranges (Push A and Pull A)
    const monthData = makeMonthData();
    const ranges = [
      { from: new Date(2025, 0, 6), to: new Date(2025, 0, 6) },
      { from: new Date(2025, 0, 8), to: new Date(2025, 0, 8) },
    ];
    // When: applyAllTimeOff is called
    const updated = applyAllTimeOff(monthData, ranges);
    // Then: Push A is marked as time off
    expect(updated[0].days[0].isRest).toBe(true);
  });

  it("returns original monthData when ranges is empty", () => {
    // Given: an empty ranges array
    const monthData = makeMonthData();
    // When: applyAllTimeOff is called
    const updated = applyAllTimeOff(monthData, []);
    // Then: the exact same reference is returned
    expect(updated).toBe(monthData);
  });

  it("returns original monthData when ranges is null", () => {
    // Given: null ranges
    const monthData = makeMonthData();
    // When: applyAllTimeOff is called
    const updated = applyAllTimeOff(monthData, null);
    // Then: the exact same reference is returned
    expect(updated).toBe(monthData);
  });
});

// ── rankPlans ─────────────────────────────────────────────────

describe("rankPlans", () => {
  it("returns top 3 candidates", () => {
    // Given: an intermediate hypertrophy profile targeting 3–5 days/week
    const profile = { dayRange: { min: 3, max: 5 }, experienceLevel: "intermediate", primaryGoal: "hypertrophy", equipment: [] };
    // When: rankPlans is called
    const ranked = rankPlans(profile, SPLIT_PRESETS, PLAN_TEMPLATES);
    // Then: at most 3 results are returned and at least 1 exists
    expect(ranked.length).toBeLessThanOrEqual(3);
    expect(ranked.length).toBeGreaterThan(0);
  });

  it("results are sorted by score descending", () => {
    // Given: an intermediate hypertrophy profile
    const profile = { dayRange: { min: 3, max: 5 }, experienceLevel: "intermediate", primaryGoal: "hypertrophy", equipment: [] };
    // When: rankPlans is called
    const ranked = rankPlans(profile, SPLIT_PRESETS, PLAN_TEMPLATES);
    // Then: each result's score is <= the previous result's score
    for (let i = 1; i < ranked.length; i++) {
      expect(ranked[i].score).toBeLessThanOrEqual(ranked[i - 1].score);
    }
  });

  it("each result has key, name, score, daysPerWeek", () => {
    // Given: an intermediate hypertrophy profile
    const profile = { dayRange: { min: 3, max: 5 }, experienceLevel: "intermediate", primaryGoal: "hypertrophy", equipment: [] };
    // When: rankPlans is called
    const ranked = rankPlans(profile, SPLIT_PRESETS, PLAN_TEMPLATES);
    // Then: every result contains the required fields
    ranked.forEach(r => {
      expect(r).toHaveProperty("key");
      expect(r).toHaveProperty("name");
      expect(r).toHaveProperty("score");
      expect(r).toHaveProperty("daysPerWeek");
    });
  });

  it("beginner profile scores beginner-tagged plans higher", () => {
    // Given: a beginner general-fitness profile targeting 3 days/week
    const profile = { dayRange: { min: 3, max: 3 }, experienceLevel: "beginner", primaryGoal: "general_fitness", equipment: [] };
    // When: rankPlans is called
    const ranked = rankPlans(profile, SPLIT_PRESETS, PLAN_TEMPLATES);
    // Then: the top result has a positive score
    expect(ranked[0].score).toBeGreaterThan(0);
  });
});
