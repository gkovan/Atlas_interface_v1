import { describe, it, expect, beforeEach, vi } from "vitest";
import { getWorkoutLogKey, migrateLegacyWorkoutLog, DEFAULT_PROFILE } from "../storage.js";

describe("getWorkoutLogKey", () => {
  it("creates scoped key from planId and dayNum", () => {
    // Given: a valid planId and dayNum
    // When: getWorkoutLogKey is called
    // Then: returns a colon-separated scoped key
    expect(getWorkoutLogKey("plan_abc", 5)).toBe("plan_abc:5");
  });

  it("uses 'legacy' prefix when planId is null", () => {
    // Given: a null planId
    // When: getWorkoutLogKey is called
    // Then: falls back to "legacy" prefix
    expect(getWorkoutLogKey(null, 3)).toBe("legacy:3");
  });

  it("uses 'legacy' prefix when planId is undefined", () => {
    // Given: an undefined planId
    // When: getWorkoutLogKey is called
    // Then: falls back to "legacy" prefix
    expect(getWorkoutLogKey(undefined, 7)).toBe("legacy:7");
  });
});

describe("migrateLegacyWorkoutLog", () => {
  it("migrates legacy key to scoped key and removes legacy", () => {
    // Given: logs stored under a bare dayNum key ("5")
    const logs = { "5": { "0_0": { w: 100, reps: 10 } } };
    // When: migrateLegacyWorkoutLog is called with the matching planId
    const result = migrateLegacyWorkoutLog(5, "plan_abc", logs);
    // Then: data moves to the scoped key and the legacy key is removed
    expect(result["plan_abc:5"]).toEqual({ "0_0": { w: 100, reps: 10 } });
    expect(result["5"]).toBeUndefined();
  });

  it("does not overwrite existing scoped key", () => {
    // Given: both a legacy key and an already-migrated scoped key exist
    const logs = {
      "5": { "0_0": { w: 100, reps: 10 } },
      "plan_abc:5": { "0_0": { w: 200, reps: 8 } },
    };
    // When: migrateLegacyWorkoutLog is called
    const result = migrateLegacyWorkoutLog(5, "plan_abc", logs);
    // Then: the existing scoped key is preserved (not overwritten by legacy data)
    expect(result["plan_abc:5"]).toEqual({ "0_0": { w: 200, reps: 8 } });
  });

  it("returns logs unchanged if no legacy key", () => {
    // Given: logs already stored under a scoped key only
    const logs = { "plan_abc:5": { "0_0": { w: 200, reps: 8 } } };
    // When: migrateLegacyWorkoutLog is called
    const result = migrateLegacyWorkoutLog(5, "plan_abc", logs);
    // Then: logs are returned unchanged
    expect(result).toEqual(logs);
  });

  it("does not mutate the original logs object", () => {
    // Given: a logs object with a legacy key
    const logs = { "5": { "0_0": { w: 100, reps: 10 } } };
    // When: migrateLegacyWorkoutLog is called
    const result = migrateLegacyWorkoutLog(5, "plan_abc", logs);
    // Then: the original object is untouched and a new object is returned
    expect(logs["5"]).toBeDefined();
    expect(result).not.toBe(logs);
  });
});

describe("DEFAULT_PROFILE", () => {
  it("has expected default values", () => {
    // Given / When: DEFAULT_PROFILE is imported
    // Then: all fields are initialised to safe empty defaults
    expect(DEFAULT_PROFILE.displayName).toBe("");
    expect(DEFAULT_PROFILE.unitPreference).toBe("imperial");
    expect(DEFAULT_PROFILE.onboardingCompleted).toBe(false);
    expect(DEFAULT_PROFILE.equipment).toEqual([]);
    expect(DEFAULT_PROFILE.injuries).toEqual([]);
    expect(DEFAULT_PROFILE.focusMuscles).toEqual([]);
    expect(DEFAULT_PROFILE.secondaryGoals).toEqual([]);
  });
});
