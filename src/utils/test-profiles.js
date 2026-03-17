/**
 * Test profile seed data for development/testing.
 *
 * Profile 1 ("onboarding" / "onboarding"):
 *   Always resets to onboarding flow on every login.
 *
 * Profile 2 ("history" / "history"):
 *   Seeds 4 months of PPL workout history. Goes through onboarding once,
 *   then behaves as a regular profile with rich history data.
 */

import { EXERCISE_DEFAULTS } from "../data/exercise-data.js";
import { SPLIT_PRESETS } from "../data/split-presets.js";
import { createPlanId } from "./plan-engine.js";

const TEST_KEY = "atlas_test_profile";        // "onboarding" | "history" | null
const HISTORY_SEEDED = "atlas_test_history_seeded";

/* ── Public API ─────────────────────────────────────────────── */

export function isTestMode() {
  try { return !!localStorage.getItem(TEST_KEY); } catch { return false; }
}

export function getTestProfile() {
  try { return localStorage.getItem(TEST_KEY); } catch { return null; }
}

export function exitTestMode() {
  const keys = Object.keys(localStorage).filter(k => k.startsWith("atlas_"));
  keys.forEach(k => { try { localStorage.removeItem(k); } catch {} });
  try { localStorage.removeItem(TEST_KEY); } catch {}
  try { localStorage.removeItem(HISTORY_SEEDED); } catch {}
}

/**
 * Check if the given credentials match a test profile.
 * Accepts the raw form values (email field can be just "onboarding" or "history").
 */
export function matchTestCredentials(email, password) {
  const name = email.trim().toLowerCase().replace(/@.*$/, "");
  if (name === "onboarding" && password === "onboarding") return "onboarding";
  if (name === "history" && password === "history") return "history";
  return null;
}

/**
 * Activate the onboarding test profile.
 * Clears all Atlas data so onboarding always starts fresh.
 */
export function activateOnboardingProfile() {
  // Wipe everything
  const keys = Object.keys(localStorage).filter(k => k.startsWith("atlas_"));
  keys.forEach(k => { try { localStorage.removeItem(k); } catch {} });
  try { localStorage.removeItem(HISTORY_SEEDED); } catch {}

  localStorage.setItem(TEST_KEY, "onboarding");
  // Profile with onboardingCompleted = false → forces onboarding
  localStorage.setItem("atlas_profile", JSON.stringify({ onboardingCompleted: false }));
}

/**
 * Activate the history test profile.
 * Seeds 4 months of PPL workout history (only on first activation).
 * Does NOT mark onboarding as complete so user goes through it once.
 */
export function activateHistoryProfile() {
  localStorage.setItem(TEST_KEY, "history");

  // Only seed history once
  const alreadySeeded = localStorage.getItem(HISTORY_SEEDED) === "true";
  if (!alreadySeeded) {
    const history = generatePPLHistory();
    localStorage.setItem("atlas_history", JSON.stringify(history));
    localStorage.setItem(HISTORY_SEEDED, "true");
    // Don't set onboarding as complete — user will go through it once
    localStorage.setItem("atlas_profile", JSON.stringify({ onboardingCompleted: false }));
  }
}

/* ── PPL History Generator ──────────────────────────────────── */

const PPL_TEMPLATE = SPLIT_PRESETS.ppl.weekTemplate;

// Training days only (not rest)
const TRAINING_DAYS = PPL_TEMPLATE.filter(
  d => !(d.isRest || (!d.exercises.length && d.label === "Rest"))
);

/**
 * Generate 4 months (4 × 4-week cycles) of PPL workout history.
 *
 * Characteristics:
 * - ~90% completion per workout (some sets at reduced reps)
 * - 1 fully missed workout (Pull A, cycle 2 week 2)
 * - 1 shifted workout (Push B, cycle 3 week 3)
 * - Progressive overload across cycles
 */
function generatePPLHistory() {
  // Start date: ~4 months ago, aligned to Monday
  const now = new Date();
  const startDate = new Date(now);
  startDate.setDate(startDate.getDate() - 16 * 7); // 16 weeks back
  // Align to Monday
  const dayBack = (startDate.getDay() + 6) % 7;
  startDate.setDate(startDate.getDate() - dayBack);

  const history = [];

  for (let cycle = 0; cycle < 4; cycle++) {
    const cycleStart = new Date(startDate);
    cycleStart.setDate(cycleStart.getDate() + cycle * 28);

    const planId = createPlanId();
    // Progressive base strength: +5% per cycle
    const cycleMultiplier = 1 + cycle * 0.05;
    const logs = {};

    for (let week = 0; week < 4; week++) {
      // Weekly overload within cycle: +2.5% per week, week 4 is taper at 90%
      const weekMultiplier = week === 3
        ? 0.90
        : 1 + week * 0.025;

      const totalMultiplier = cycleMultiplier * weekMultiplier;

      let trainingDayIdx = 0;
      for (let dayOfWeek = 0; dayOfWeek < 7; dayOfWeek++) {
        const dayTemplate = PPL_TEMPLATE[dayOfWeek];
        const isRest = dayTemplate.isRest || (!dayTemplate.exercises.length && dayTemplate.label === "Rest");
        if (isRest) continue;

        const dayNum = week * 7 + dayOfWeek + 1;
        const dayDate = new Date(cycleStart);
        dayDate.setDate(dayDate.getDate() + week * 7 + dayOfWeek);

        const workoutId = `wk_test_c${cycle}_w${week}_d${dayOfWeek}`;

        // --- Special cases ---

        // Missed workout: Pull A (dayOfWeek=1) in cycle 1, week 1
        if (cycle === 1 && week === 1 && dayOfWeek === 1) {
          // No log entry = missed workout
          trainingDayIdx++;
          continue;
        }

        // Shifted workout: Push B (dayOfWeek=4) in cycle 2, week 2
        // Shifted forward by 1 day (done on the rest day instead)
        const isShifted = cycle === 2 && week === 2 && dayOfWeek === 4;
        const shiftedDate = isShifted
          ? new Date(dayDate.getTime() + 24 * 60 * 60 * 1000)
          : null;

        // Generate completed sets
        const completedSets = [];
        const exercises = dayTemplate.exercises;

        exercises.forEach((entry) => {
          const exId = typeof entry === "string" ? entry : entry.id;
          const defaults = EXERCISE_DEFAULTS[exId] || { sets: 3, reps: 10, weight: 0 };
          const targetWeight = defaults.weight > 0
            ? roundTo5(defaults.weight * totalMultiplier)
            : 0;
          const targetReps = defaults.reps;

          for (let s = 0; s < defaults.sets; s++) {
            // ~90% quality: 10% chance a set is "degraded"
            const degraded = seededRandom(cycle, week, dayOfWeek, exId, s) < 0.10;

            let reps = targetReps;
            let weight = targetWeight;
            let rpe = 7 + Math.floor(seededRandom(cycle, week, dayOfWeek, exId, s + 100) * 2); // 7-8

            if (degraded) {
              // Reduce reps by 1-2, bump RPE
              reps = Math.max(1, targetReps - 1 - Math.floor(seededRandom(cycle, week, dayOfWeek, exId, s + 200) * 2));
              rpe = 9 + Math.floor(seededRandom(cycle, week, dayOfWeek, exId, s + 300) * 1.5); // 9-10
              if (rpe > 10) rpe = 10;
            }

            completedSets.push({
              exercise_id: exId,
              reps,
              weight,
              rpe,
            });
          }
        });

        // Session timing: 45-75 min
        const durationMin = 45 + Math.floor(seededRandom(cycle, week, dayOfWeek, "dur", 0) * 30);
        const startedAt = new Date(shiftedDate || dayDate);
        startedAt.setHours(6 + Math.floor(seededRandom(cycle, week, dayOfWeek, "hour", 0) * 12)); // 6am-6pm
        startedAt.setMinutes(Math.floor(seededRandom(cycle, week, dayOfWeek, "min", 0) * 60));
        const completedAt = new Date(startedAt.getTime() + durationMin * 60 * 1000);

        const logEntry = {
          completed_sets: completedSets,
          started_at: startedAt.toISOString(),
          completed_at: completedAt.toISOString(),
          duration_seconds: durationMin * 60,
        };

        if (isShifted) {
          logEntry.notes = "Shifted from previous day — schedule conflict";
        }

        // Random motivational notes on ~15% of workouts
        if (!isShifted && seededRandom(cycle, week, dayOfWeek, "note", 0) < 0.15) {
          const notes = [
            "Felt strong today",
            "Good pump",
            "Solid session",
            "Energy was low but pushed through",
            "PR on bench!",
            "Quick and efficient",
            "Focused on mind-muscle connection",
          ];
          const idx = Math.floor(seededRandom(cycle, week, dayOfWeek, "noteIdx", 0) * notes.length);
          logEntry.notes = notes[idx];
        }

        logs[workoutId] = logEntry;
        trainingDayIdx++;
      }
    }

    const cycleEnd = new Date(cycleStart);
    cycleEnd.setDate(cycleEnd.getDate() + 27);

    history.push({
      planId,
      splitName: "Push / Pull / Legs",
      archivedAt: cycleEnd.toISOString(),
      logs,
    });
  }

  return history;
}

/* ── Helpers ─────────────────────────────────────────────────── */

function roundTo5(n) {
  return Math.round(n / 5) * 5;
}

/** Deterministic pseudo-random based on seed values (for reproducible test data). */
function seededRandom(...seeds) {
  let hash = 0;
  const str = seeds.map(String).join("_");
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32-bit integer
  }
  // Map to 0-1 range
  return Math.abs(hash % 10000) / 10000;
}
