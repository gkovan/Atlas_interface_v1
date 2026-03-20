import { describe, it, expect } from "vitest";
import { suggestProgression, suggestDayProgression } from "../progression-engine.js";

// ── suggestProgression ────────────────────────────────────────

describe("suggestProgression", () => {
  it("returns maintain when no log data", () => {
    // Given: planned sets exist but no session was logged
    const plannedSets = [{ r: 8, w: 135 }, { r: 8, w: 135 }, { r: 8, w: 135 }];
    // When: suggestProgression is called with empty lastSessionSets
    const result = suggestProgression({ exerciseId: "barbell_bench_press", plannedSets, lastSessionSets: [] });
    // Then: action is "maintain" and sets mirror the plan
    expect(result.action).toBe("maintain");
    expect(result.sets.length).toBe(3);
    expect(result.sets[0].w).toBe(135);
  });

  it("returns no_data when no planned sets", () => {
    // Given: no planned sets at all
    // When: suggestProgression is called
    const result = suggestProgression({ exerciseId: "barbell_bench_press", plannedSets: [], lastSessionSets: [] });
    // Then: action is "no_data"
    expect(result.action).toBe("no_data");
  });

  it("suggests weight increase when all targets hit (barbell)", () => {
    // Given: all 3 sets completed at exactly the planned weight and reps
    const plannedSets     = [{ r: 8, w: 135 }, { r: 8, w: 135 }, { r: 8, w: 135 }];
    const lastSessionSets = [{ reps: 8, w: 135 }, { reps: 8, w: 135 }, { reps: 8, w: 135 }];
    // When: suggestProgression is called
    const result = suggestProgression({ exerciseId: "barbell_bench_press", plannedSets, lastSessionSets });
    // Then: action is "increase_weight" and weight goes up by 5 lbs (barbell increment)
    expect(result.action).toBe("increase_weight");
    expect(result.sets[0].w).toBe(140);
  });

  it("suggests rep increase for bodyweight exercises", () => {
    // Given: all sets completed at bodyweight (w = 0)
    const plannedSets     = [{ r: 8, w: 0 }, { r: 8, w: 0 }, { r: 8, w: 0 }];
    const lastSessionSets = [{ reps: 8, w: 0 }, { reps: 8, w: 0 }, { reps: 8, w: 0 }];
    // When: suggestProgression is called for a pull-up
    const result = suggestProgression({ exerciseId: "pull_up", plannedSets, lastSessionSets });
    // Then: action is "increase_reps" and reps go up by 1 (hypertrophy range increment)
    expect(result.action).toBe("increase_reps");
    expect(result.sets[0].r).toBe(9);
    expect(result.sets[0].w).toBe(0);
  });

  it("maintains when close to targets but not quite there", () => {
    // Given: one set missed the rep target by 1
    const plannedSets     = [{ r: 8, w: 135 }, { r: 8, w: 135 }, { r: 8, w: 135 }];
    const lastSessionSets = [{ reps: 8, w: 135 }, { reps: 7, w: 135 }, { reps: 7, w: 135 }];
    // When: suggestProgression is called
    const result = suggestProgression({ exerciseId: "barbell_bench_press", plannedSets, lastSessionSets });
    // Then: action is "maintain" — keep the same weight and push for full reps
    expect(result.action).toBe("maintain");
    expect(result.sets[0].w).toBe(135);
  });

  it("suggests weight decrease when struggling significantly", () => {
    // Given: only 2 of 3 sets completed with very low reps
    const plannedSets     = [{ r: 8, w: 135 }, { r: 8, w: 135 }, { r: 8, w: 135 }];
    const lastSessionSets = [{ reps: 4, w: 135 }, { reps: 3, w: 135 }];
    // When: suggestProgression is called
    const result = suggestProgression({ exerciseId: "barbell_bench_press", plannedSets, lastSessionSets });
    // Then: action is "decrease_weight" and weight drops by 5 lbs
    expect(result.action).toBe("decrease_weight");
    expect(result.sets[0].w).toBe(130);
  });

  it("maintains when partially completing sets but doing okay on reps", () => {
    // Given: 2 of 3 sets completed with acceptable reps
    const plannedSets     = [{ r: 8, w: 135 }, { r: 8, w: 135 }, { r: 8, w: 135 }];
    const lastSessionSets = [{ reps: 8, w: 135 }, { reps: 7, w: 135 }];
    // When: suggestProgression is called
    const result = suggestProgression({ exerciseId: "barbell_bench_press", plannedSets, lastSessionSets });
    // Then: action is "maintain" — finish all sets before progressing
    expect(result.action).toBe("maintain");
  });

  it("suggests deload after 3+ sessions with no progress", () => {
    // Given: 3 identical stagnant sessions all falling short of targets
    const stagnantSessions = [
      [{ reps: 6, w: 135 }, { reps: 5, w: 135 }, { reps: 4, w: 135 }],
      [{ reps: 6, w: 135 }, { reps: 5, w: 135 }, { reps: 4, w: 135 }],
      [{ reps: 6, w: 135 }, { reps: 5, w: 135 }, { reps: 4, w: 135 }],
    ];
    const plannedSets = [{ r: 8, w: 135 }, { r: 8, w: 135 }, { r: 8, w: 135 }];
    // When: suggestProgression is called with the stagnant history
    const result = suggestProgression({
      exerciseId: "barbell_bench_press",
      plannedSets,
      lastSessionSets: stagnantSessions[2],
      recentSessions: stagnantSessions,
    });
    // Then: action is "deload_suggestion" and weight is reduced
    expect(result.action).toBe("deload_suggestion");
    expect(result.sets[0].w).toBeLessThan(135);
  });

  it("weight increments are rounded to nearest increment", () => {
    // Given: a planned weight that is not a multiple of 5 (137 lbs)
    const plannedSets     = [{ r: 8, w: 137 }];
    const lastSessionSets = [{ reps: 8, w: 137 }];
    // When: suggestProgression is called
    const result = suggestProgression({ exerciseId: "barbell_bench_press", plannedSets, lastSessionSets });
    // Then: the suggested weight is rounded to the nearest 5
    expect(result.sets[0].w % 5).toBe(0);
  });

  it("handles strength rep range correctly", () => {
    // Given: a strength-range plan (3 reps) completed at target
    const plannedSets     = [{ r: 3, w: 315 }, { r: 3, w: 315 }];
    const lastSessionSets = [{ reps: 3, w: 315 }, { reps: 3, w: 315 }];
    // When: suggestProgression is called for a squat
    const result = suggestProgression({ exerciseId: "barbell_back_squat", plannedSets, lastSessionSets });
    // Then: action is "increase_weight" and weight goes up by 5 lbs
    expect(result.action).toBe("increase_weight");
    expect(result.sets[0].w).toBe(320);
  });

  it("handles endurance rep range correctly", () => {
    // Given: an endurance-range plan (15 reps) completed at target
    const plannedSets     = [{ r: 15, w: 15 }];
    const lastSessionSets = [{ reps: 15, w: 15 }];
    // When: suggestProgression is called for a lateral raise
    const result = suggestProgression({ exerciseId: "lateral_raise", plannedSets, lastSessionSets });
    // Then: action is "increase_weight"
    expect(result.action).toBe("increase_weight");
  });
});

// ── suggestDayProgression ─────────────────────────────────────

describe("suggestDayProgression", () => {
  it("returns suggestions for each exercise in the day", () => {
    // Given: a day with two exercises, both fully logged
    const day = {
      exercises: [
        { exercise_id: "barbell_bench_press", sets: [{ r: 8, w: 135 }, { r: 8, w: 135 }] },
        { exercise_id: "dumbbell_fly",        sets: [{ r: 12, w: 30 }, { r: 12, w: 30 }] },
      ],
    };
    const dayLog = {
      "0_0": { w: 135, reps: 8 }, "0_1": { w: 135, reps: 8 },
      "1_0": { w: 30,  reps: 12 }, "1_1": { w: 30,  reps: 12 },
    };
    // When: suggestDayProgression is called
    const suggestions = suggestDayProgression({ day, dayLog, exerciseHistory: {} });
    // Then: one suggestion per exercise with all required fields
    expect(suggestions.length).toBe(2);
    expect(suggestions[0].exerciseId).toBe("barbell_bench_press");
    expect(suggestions[1].exerciseId).toBe("dumbbell_fly");
    expect(suggestions[0]).toHaveProperty("action");
    expect(suggestions[0]).toHaveProperty("sets");
    expect(suggestions[0]).toHaveProperty("reason");
    expect(suggestions[0]).toHaveProperty("exerciseName");
  });

  it("handles empty day", () => {
    // Given: a day with no exercises
    // When: suggestDayProgression is called
    const suggestions = suggestDayProgression({ day: { exercises: [] }, dayLog: {}, exerciseHistory: {} });
    // Then: an empty array is returned
    expect(suggestions).toEqual([]);
  });

  it("handles null day", () => {
    // Given: a null day object
    // When: suggestDayProgression is called
    const suggestions = suggestDayProgression({ day: null, dayLog: {}, exerciseHistory: {} });
    // Then: an empty array is returned without throwing
    expect(suggestions).toEqual([]);
  });

  it("works without dayLog", () => {
    // Given: a day with one exercise but no log data
    const day = { exercises: [{ exercise_id: "barbell_bench_press", sets: [{ r: 8, w: 135 }] }] };
    // When: suggestDayProgression is called with null dayLog
    const suggestions = suggestDayProgression({ day, dayLog: null, exerciseHistory: {} });
    // Then: one suggestion is returned with action "maintain"
    expect(suggestions.length).toBe(1);
    expect(suggestions[0].action).toBe("maintain");
  });
});
