import { describe, it, expect } from "vitest";
import { generateInsights, getHighPriorityInsights, CATEGORY, PRIORITY } from "../insights-engine.js";

// ── Test helper: build a mock intelligence report ───────────

function makeReport(overrides = {}) {
  return {
    readiness: { overall: 70, components: { planQuality: 75, executionConsistency: 80, progressionTrend: 50 } },
    planAnalysis: {
      overallScore: 75,
      alerts: [],
      effectiveSets: { Chest: 12, Lats: 10, Quads: 8 },
      gaps: [],
      excesses: [],
      patternBalance: { sets: { push: 20, pull: 18, legs: 16 }, ratio: 0.9, status: "ok", label: "balanced" },
      frequency: { Chest: 2, Lats: 2, Quads: 2 },
    },
    progress: {
      overview: { totalWorkouts: 0, totalVolume: 0, avgCompletion: 0, streak: 0 },
      completion: { trainingDays: 0, completedDays: 0, pct: 0 },
      workoutHistory: [],
      weeklyTrend: [],
      prs: {},
    },
    intelligence: {
      volumeAdherence: {},
      strengthTrends: {},
      muscleBalance: {
        patternBalance: { sets: { push: 20, pull: 18, legs: 16 }, ratio: 0.9, status: "ok", label: "balanced" },
        imbalances: [],
        isBalanced: true,
      },
    },
    suggestions: { gapFills: [] },
    ...overrides,
  };
}

// ── Tests ─────────────────────────────────────────────────────

describe("generateInsights", () => {
  it("returns empty array for a report with no notable events", () => {
    // Given: a baseline report with no PRs, streaks, or issues
    const report = makeReport();
    // When: generateInsights is called
    const insights = generateInsights(report);
    // Then: an array is returned (may be empty)
    expect(Array.isArray(insights)).toBe(true);
  });

  it("detects new weight PRs", () => {
    // Given: a report with a new bench press weight PR
    const report = makeReport({
      progress: {
        ...makeReport().progress,
        prs: {
          barbell_bench_press: {
            weight: { value: 225, date: "2025-01-15" },
            est1RM: { value: 260, date: "2025-01-15" },
            volume: { value: 5000, date: "2025-01-15" },
          },
        },
      },
    });
    // When: generateInsights is called with no previous PRs
    const insights = generateInsights(report, null);
    // Then: at least one PR insight is generated with CELEBRATION category
    const prInsights = insights.filter(i => i.id.startsWith("pr_"));
    expect(prInsights.length).toBeGreaterThan(0);
    expect(prInsights[0].category).toBe(CATEGORY.CELEBRATION);
  });

  it("detects PR improvements over previous snapshot", () => {
    // Given: a previous PR of 200 lbs and a current PR of 225 lbs
    const previousPRs = {
      barbell_bench_press: {
        weight: { value: 200, date: "2025-01-01" },
        est1RM: { value: 230, date: "2025-01-01" },
      },
    };
    const report = makeReport({
      progress: {
        ...makeReport().progress,
        prs: {
          barbell_bench_press: {
            weight: { value: 225, date: "2025-01-15" },
            est1RM: { value: 260, date: "2025-01-15" },
            volume: { value: 5000, date: "2025-01-15" },
          },
        },
      },
    });
    // When: generateInsights is called with the previous snapshot
    const insights = generateInsights(report, previousPRs);
    // Then: a weight PR insight is generated with the new value
    const weightPR = insights.find(i => i.id === "pr_weight_barbell_bench_press");
    expect(weightPR).toBeDefined();
    expect(weightPR.value).toBe(225);
  });

  it("does not generate PR insight when current matches previous", () => {
    // Given: current and previous PRs are identical
    const prs = {
      barbell_bench_press: {
        weight: { value: 200, date: "2025-01-01" },
        est1RM: { value: 230, date: "2025-01-01" },
        volume: { value: 4000, date: "2025-01-01" },
      },
    };
    const report = makeReport({
      progress: { ...makeReport().progress, prs },
    });
    // When: generateInsights is called with the same PRs as previous
    const insights = generateInsights(report, prs);
    // Then: no PR insights are generated
    const prInsights = insights.filter(i => i.id.startsWith("pr_"));
    expect(prInsights.length).toBe(0);
  });

  it("detects streak milestones", () => {
    // Given: streak counts that are known milestones (3, 5, 7, 10)
    [3, 5, 7, 10].forEach(streak => {
      const report = makeReport({
        progress: {
          ...makeReport().progress,
          overview: { totalWorkouts: streak, totalVolume: 0, avgCompletion: 100, streak },
        },
      });
      // When: generateInsights is called
      const insights = generateInsights(report);
      // Then: a streak insight with the correct id and CELEBRATION category is present
      const streakInsight = insights.find(i => i.id === `streak_${streak}`);
      expect(streakInsight).toBeDefined();
      expect(streakInsight.category).toBe(CATEGORY.CELEBRATION);
    });
  });

  it("does not detect non-milestone streaks", () => {
    // Given: a streak of 4 (not a milestone)
    const report = makeReport({
      progress: {
        ...makeReport().progress,
        overview: { totalWorkouts: 4, totalVolume: 0, avgCompletion: 100, streak: 4 },
      },
    });
    // When: generateInsights is called
    const insights = generateInsights(report);
    // Then: no streak insight is generated
    const streakInsight = insights.find(i => i.id.startsWith("streak_"));
    expect(streakInsight).toBeUndefined();
  });

  it("detects workout milestones", () => {
    // Given: a report with exactly 10 total workouts
    const report = makeReport({
      progress: {
        ...makeReport().progress,
        overview: { totalWorkouts: 10, totalVolume: 0, avgCompletion: 100, streak: 0 },
      },
    });
    // When: generateInsights is called
    const insights = generateInsights(report);
    // Then: a milestone_10 insight with CELEBRATION category is present
    const milestone = insights.find(i => i.id === "milestone_10");
    expect(milestone).toBeDefined();
    expect(milestone.category).toBe(CATEGORY.CELEBRATION);
  });

  it("detects strength plateaus", () => {
    // Given: bench press has been plateauing for 4 sessions
    const report = makeReport({
      intelligence: {
        ...makeReport().intelligence,
        strengthTrends: {
          barbell_bench_press: { direction: "plateau", changePct: 1, sessions: 4, latest1RM: 200 },
        },
      },
    });
    // When: generateInsights is called
    const insights = generateInsights(report);
    // Then: a stall insight with WARNING category is generated
    const stall = insights.find(i => i.id === "stall_barbell_bench_press");
    expect(stall).toBeDefined();
    expect(stall.category).toBe(CATEGORY.WARNING);
  });

  it("detects strength regression", () => {
    // Given: squat is regressing by 12% over 4 sessions
    const report = makeReport({
      intelligence: {
        ...makeReport().intelligence,
        strengthTrends: {
          barbell_back_squat: { direction: "regressing", changePct: -12, sessions: 4, latest1RM: 180 },
        },
      },
    });
    // When: generateInsights is called
    const insights = generateInsights(report);
    // Then: a regression insight with HIGH priority is generated
    const regression = insights.find(i => i.id === "regression_barbell_back_squat");
    expect(regression).toBeDefined();
    expect(regression.priority).toBe(PRIORITY.HIGH);
  });

  it("detects volume drift (significantly under)", () => {
    // Given: Chest and Lats are significantly under their planned volume
    const report = makeReport({
      intelligence: {
        ...makeReport().intelligence,
        volumeAdherence: {
          Chest: { planned: 12, actual: 4, ratio: 0.33, status: "significantly_under" },
          Lats: { planned: 10, actual: 3, ratio: 0.3, status: "significantly_under" },
        },
      },
    });
    // When: generateInsights is called
    const insights = generateInsights(report);
    // Then: a volume_drift_under WARNING insight is generated listing Chest
    const drift = insights.find(i => i.id === "volume_drift_under");
    expect(drift).toBeDefined();
    expect(drift.category).toBe(CATEGORY.WARNING);
    expect(drift.muscles).toContain("Chest");
  });

  it("detects low consistency", () => {
    // Given: only 4 of 12 training days were completed (33%)
    const report = makeReport({
      progress: {
        ...makeReport().progress,
        completion: { trainingDays: 12, completedDays: 4, pct: 33 },
      },
    });
    // When: generateInsights is called
    const insights = generateInsights(report);
    // Then: a consistency_low insight with HIGH priority is generated
    const consistency = insights.find(i => i.id === "consistency_low");
    expect(consistency).toBeDefined();
    expect(consistency.priority).toBe(PRIORITY.HIGH);
  });

  it("celebrates high consistency", () => {
    // Given: 11 of 12 training days were completed (92%)
    const report = makeReport({
      progress: {
        ...makeReport().progress,
        completion: { trainingDays: 12, completedDays: 11, pct: 92 },
      },
    });
    // When: generateInsights is called
    const insights = generateInsights(report);
    // Then: a consistency_high CELEBRATION insight is generated
    const consistency = insights.find(i => i.id === "consistency_high");
    expect(consistency).toBeDefined();
    expect(consistency.category).toBe(CATEGORY.CELEBRATION);
  });

  it("detects critical plan imbalance", () => {
    // Given: pull volume is completely absent (ratio 0, status "critical")
    const report = makeReport({
      intelligence: {
        ...makeReport().intelligence,
        muscleBalance: {
          patternBalance: { sets: { push: 20, pull: 0, legs: 16 }, ratio: 0, status: "critical", label: "no pull" },
          imbalances: [],
          isBalanced: false,
        },
      },
    });
    // When: generateInsights is called
    const insights = generateInsights(report);
    // Then: a balance_critical insight with HIGH priority is generated
    const balance = insights.find(i => i.id === "balance_critical");
    expect(balance).toBeDefined();
    expect(balance.priority).toBe(PRIORITY.HIGH);
  });

  it("suggests exercises for undertrained muscles", () => {
    // Given: Rear Delts and Calves are undertrained
    const report = makeReport({
      intelligence: {
        ...makeReport().intelligence,
        muscleBalance: {
          patternBalance: { sets: { push: 20, pull: 18, legs: 16 }, ratio: 0.9, status: "ok", label: "balanced" },
          imbalances: [
            { muscle: "Rear Delts", sets: 2, mav: 12, pctOfMAV: 17, status: "undertrained" },
            { muscle: "Calves", sets: 1, mav: 12, pctOfMAV: 8, status: "undertrained" },
          ],
          isBalanced: false,
        },
      },
    });
    // When: generateInsights is called
    const insights = generateInsights(report);
    // Then: an undertrained_muscles SUGGESTION insight is generated listing Rear Delts
    const suggestion = insights.find(i => i.id === "undertrained_muscles");
    expect(suggestion).toBeDefined();
    expect(suggestion.category).toBe(CATEGORY.SUGGESTION);
    expect(suggestion.muscles).toContain("Rear Delts");
  });

  it("sorts insights by priority then category", () => {
    // Given: a report with both HIGH priority issues and CELEBRATION insights
    const report = makeReport({
      progress: {
        ...makeReport().progress,
        overview: { totalWorkouts: 10, totalVolume: 50000, avgCompletion: 33, streak: 0 },
        completion: { trainingDays: 12, completedDays: 4, pct: 33 },
        prs: {
          barbell_bench_press: {
            weight: { value: 225, date: "2025-01-15" },
            est1RM: { value: 260, date: "2025-01-15" },
            volume: { value: 5000, date: "2025-01-15" },
          },
        },
      },
      intelligence: {
        ...makeReport().intelligence,
        strengthTrends: {
          barbell_back_squat: { direction: "regressing", changePct: -12, sessions: 4, latest1RM: 180 },
        },
      },
    });
    // When: generateInsights is called
    const insights = generateInsights(report, null);
    // Then: the first insight has HIGH priority
    expect(insights.length).toBeGreaterThan(1);
    expect(insights[0].priority).toBe(PRIORITY.HIGH);
  });

  it("deduplicates insights by id", () => {
    // Given: a report that could trigger overlapping generators
    const report = makeReport({
      progress: {
        ...makeReport().progress,
        overview: { totalWorkouts: 5, totalVolume: 0, avgCompletion: 100, streak: 5 },
      },
    });
    // When: generateInsights is called
    const insights = generateInsights(report);
    // Then: no duplicate IDs exist in the result
    const ids = insights.map(i => i.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("getHighPriorityInsights", () => {
  it("returns only high priority insights", () => {
    // Given: a report with low consistency (triggers HIGH priority)
    const report = makeReport({
      progress: {
        ...makeReport().progress,
        overview: { totalWorkouts: 10, totalVolume: 50000, avgCompletion: 100, streak: 5 },
        completion: { trainingDays: 12, completedDays: 4, pct: 33 },
      },
    });
    // When: getHighPriorityInsights is called
    const high = getHighPriorityInsights(report);
    // Then: every returned insight has HIGH priority
    high.forEach(i => expect(i.priority).toBe(PRIORITY.HIGH));
  });
});
