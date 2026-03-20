import { describe, it, expect } from "vitest";
import {
  DAY_NAMES, MO_NAMES, PATTERN_COLORS, MUSCLE_COLORS,
  summarizeSets, getDayPattern, getDaySets, getDayVol, getWeekSets, getWeekVol,
  calcMuscleVol, weekMuscleVol, getVolumeZone, getZoneColor, getZoneText,
  goalPctColor, calcGoalPcts, overallGoalPct,
} from "../helpers.js";

describe("helpers constants", () => {
  it("DAY_NAMES has 7 entries", () => {
    // Given / When: module is imported
    // Then: DAY_NAMES contains exactly 7 day abbreviations starting with Sun
    expect(DAY_NAMES).toHaveLength(7);
    expect(DAY_NAMES[0]).toBe("Sun");
  });

  it("MO_NAMES has 12 entries", () => {
    // Given / When: module is imported
    // Then: MO_NAMES contains exactly 12 month abbreviations starting with Jan
    expect(MO_NAMES).toHaveLength(12);
    expect(MO_NAMES[0]).toBe("Jan");
  });

  it("PATTERN_COLORS has push/pull/legs", () => {
    // Given / When: module is imported
    // Then: all three movement pattern keys are defined
    expect(PATTERN_COLORS.push).toBeDefined();
    expect(PATTERN_COLORS.pull).toBeDefined();
    expect(PATTERN_COLORS.legs).toBeDefined();
  });

  it("MUSCLE_COLORS covers major muscles", () => {
    // Given / When: module is imported
    // Then: primary muscle groups have colour mappings
    expect(MUSCLE_COLORS.Chest).toBeDefined();
    expect(MUSCLE_COLORS.Quads).toBeDefined();
    expect(MUSCLE_COLORS.Lats).toBeDefined();
  });
});

describe("summarizeSets", () => {
  it("returns zeroed summary for empty entry", () => {
    // Given: an exercise entry with no sets
    const entry = { setDetails: [] };
    // When: summarizeSets is called
    const result = summarizeSets(entry);
    // Then: count is 0 and repsRange shows zero
    expect(result.count).toBe(0);
    expect(result.repsRange).toBe("0");
  });

  it("returns correct summary for uniform sets", () => {
    // Given: two identical sets at 135 lbs × 10 reps
    const entry = { setDetails: [{ reps: 10, weight: 135 }, { reps: 10, weight: 135 }] };
    // When: summarizeSets is called
    const result = summarizeSets(entry);
    // Then: count is 2 and ranges show single values (no range needed)
    expect(result.count).toBe(2);
    expect(result.repsRange).toBe("10");
    expect(result.weightRange).toBe("135");
  });

  it("returns ranges for varied sets", () => {
    // Given: two sets with different reps and weights
    const entry = { setDetails: [{ reps: 8, weight: 100 }, { reps: 12, weight: 150 }] };
    // When: summarizeSets is called
    const result = summarizeSets(entry);
    // Then: ranges reflect min–max values
    expect(result.repsRange).toBe("8-12");
    expect(result.weightRange).toBe("100-150");
  });

  it("shows BW for zero weight", () => {
    // Given: a bodyweight set (weight = 0)
    const entry = { setDetails: [{ reps: 10, weight: 0 }] };
    // When: summarizeSets is called
    const result = summarizeSets(entry);
    // Then: weightRange displays "BW" instead of 0
    expect(result.weightRange).toBe("BW");
  });
});

describe("getDayPattern", () => {
  it("returns null for rest days", () => {
    // Given: a rest day with no exercises
    // When: getDayPattern is called
    // Then: null is returned
    expect(getDayPattern({ isRest: true, exercises: [] })).toBeNull();
  });

  it("returns pattern of first exercise", () => {
    // Given: a training day whose first exercise is a push movement
    const day = { isRest: false, exercises: [{ exercise_id: "barbell_bench_press", sets: [{ r: 10, w: 135 }] }] };
    // When: getDayPattern is called
    const pattern = getDayPattern(day);
    // Then: the pattern is "push"
    expect(pattern).toBe("push");
  });
});

describe("getDaySets / getDayVol", () => {
  const day = {
    exercises: [
      { exercise_id: "barbell_bench_press", sets: [{ r: 10, w: 100 }, { r: 8, w: 120 }] },
      { exercise_id: "overhead_press_barbell", sets: [{ r: 10, w: 50 }] },
    ],
  };

  it("counts total sets", () => {
    // Given: a day with 2 + 1 sets across two exercises
    // When: getDaySets is called
    // Then: total set count is 3
    expect(getDaySets(day)).toBe(3);
  });

  it("calculates total volume", () => {
    // Given: sets with known weights and reps (10×100) + (8×120) + (10×50)
    // When: getDayVol is called
    // Then: total volume is 1000 + 960 + 500 = 2460
    expect(getDayVol(day)).toBe(2460);
  });
});

describe("getWeekSets / getWeekVol", () => {
  const week = {
    days: [
      { exercises: [{ exercise_id: "a", sets: [{ r: 10, w: 100 }] }] },
      { exercises: [{ exercise_id: "b", sets: [{ r: 5, w: 200 }] }] },
    ],
  };

  it("sums sets across days", () => {
    // Given: a week with one set per day across two days
    // When: getWeekSets is called
    // Then: total is 2
    expect(getWeekSets(week)).toBe(2);
  });

  it("sums volume across days", () => {
    // Given: day 1 = 10×100 = 1000, day 2 = 5×200 = 1000
    // When: getWeekVol is called
    // Then: total volume is 2000
    expect(getWeekVol(week)).toBe(2000);
  });
});

describe("getVolumeZone", () => {
  const lm = { mev: 8, mav: 16, mrv: 22 };

  it("returns below when under mev", () => {
    // Given: effective sets (5) below MEV (8)
    // When: getVolumeZone is called
    // Then: zone is "below"
    expect(getVolumeZone(5, lm)).toBe("below");
  });

  it("returns productive in mev-mav range", () => {
    // Given: effective sets (12) between MEV (8) and MAV (16)
    // When: getVolumeZone is called
    // Then: zone is "productive"
    expect(getVolumeZone(12, lm)).toBe("productive");
  });

  it("returns high in mav-mrv range", () => {
    // Given: effective sets (18) between MAV (16) and MRV (22)
    // When: getVolumeZone is called
    // Then: zone is "high"
    expect(getVolumeZone(18, lm)).toBe("high");
  });

  it("returns over when above mrv", () => {
    // Given: effective sets (25) above MRV (22)
    // When: getVolumeZone is called
    // Then: zone is "over"
    expect(getVolumeZone(25, lm)).toBe("over");
  });

  it("returns unknown if no landmark", () => {
    // Given: no landmark data (null)
    // When: getVolumeZone is called
    // Then: zone is "unknown"
    expect(getVolumeZone(10, null)).toBe("unknown");
  });
});

describe("getZoneColor / getZoneText", () => {
  it("maps zones to colors", () => {
    // Given: known zone strings
    // When: getZoneColor is called
    // Then: correct hex colours are returned
    expect(getZoneColor("below")).toBe("#EF4444");
    expect(getZoneColor("productive")).toBe("#22C55E");
  });

  it("maps zones to text", () => {
    // Given: known zone strings
    // When: getZoneText is called
    // Then: human-readable labels are returned
    expect(getZoneText("productive")).toBe("Productive");
    expect(getZoneText("over")).toBe("Over MRV");
  });
});

describe("goalPctColor", () => {
  it("returns green for >= 80%", () => {
    // Given: percentages at or above the 80% threshold
    // When: goalPctColor is called
    // Then: green hex is returned
    expect(goalPctColor(100)).toBe("#22C55E");
    expect(goalPctColor(80)).toBe("#22C55E");
  });

  it("returns red for < 80%", () => {
    // Given: percentages below the 80% threshold
    // When: goalPctColor is called
    // Then: red hex is returned
    expect(goalPctColor(79)).toBe("#EF4444");
    expect(goalPctColor(30)).toBe("#EF4444");
    expect(goalPctColor(0)).toBe("#EF4444");
  });
});

describe("calcGoalPcts", () => {
  it("calculates percentages relative to MAV", () => {
    // Given: Chest volume exactly at MAV (16 sets)
    // When: calcGoalPcts is called
    // Then: Chest pct is 100 and eff/target are correct
    const result = calcGoalPcts({ Chest: 16 });
    expect(result.Chest.pct).toBe(100);
    expect(result.Chest.eff).toBe(16);
    expect(result.Chest.target).toBe(16);
  });

  it("fills missing muscles with 0", () => {
    // Given: an empty volume map
    // When: calcGoalPcts is called
    // Then: all muscles default to 0 effective sets and 0%
    const result = calcGoalPcts({});
    expect(result.Chest.pct).toBe(0);
    expect(result.Chest.eff).toBe(0);
  });
});

describe("overallGoalPct", () => {
  it("averages capped percentages", () => {
    // Given: Chest at 100% and Quads at 50%
    const goalPcts = {
      Chest: { eff: 16, target: 16, pct: 100 },
      Quads: { eff: 8, target: 16, pct: 50 },
    };
    // When: overallGoalPct is called
    const score = overallGoalPct(goalPcts);
    // Then: average is 75
    expect(score).toBe(75);
  });

  it("caps individual pcts at 100", () => {
    // Given: Chest at 200% (double the target)
    const goalPcts = { Chest: { eff: 32, target: 16, pct: 200 } };
    // When: overallGoalPct is called
    const score = overallGoalPct(goalPcts);
    // Then: score is capped at 100
    expect(score).toBe(100);
  });

  it("returns 0 for empty input", () => {
    // Given: no muscles in the map
    // When: overallGoalPct is called
    // Then: score is 0
    expect(overallGoalPct({})).toBe(0);
  });
});

describe("calcMuscleVol", () => {
  it("accumulates weighted muscle volume", () => {
    // Given: two sets of barbell bench press (Chest contribution = 1.0)
    const exercises = [
      { exercise_id: "barbell_bench_press", sets: [{ r: 10, w: 100 }, { r: 10, w: 100 }] },
    ];
    // When: calcMuscleVol is called
    const vol = calcMuscleVol(exercises);
    // Then: Chest receives 2 effective sets (2 sets × 1.0 contribution)
    const chestEntry = vol.find(([name]) => name === "Chest");
    expect(chestEntry).toBeDefined();
    expect(chestEntry[1]).toBe(2);
  });
});

describe("weekMuscleVol", () => {
  it("accumulates volume across all days", () => {
    // Given: a week with bench press on two separate days
    const week = {
      days: [
        { exercises: [{ exercise_id: "barbell_bench_press", sets: [{ r: 10, w: 100 }] }] },
        { exercises: [{ exercise_id: "barbell_bench_press", sets: [{ r: 10, w: 100 }] }] },
      ],
    };
    // When: weekMuscleVol is called
    const vol = weekMuscleVol(week);
    // Then: Chest accumulates 2 effective sets across both days
    expect(vol.Chest).toBe(2);
  });
});
