/**
 * Storage abstraction layer.
 *
 * Reads are always fast (from localStorage).
 * Writes go to localStorage immediately AND sync to Supabase in the background.
 * On login, pullFromCloud() loads Supabase data into localStorage.
 */

import { supabase } from "../lib/supabase.js";
import { buildPlanFromPreset } from "./plan-engine.js";
import { isTestMode } from "./test-profiles.js";

const PREFIX = "atlas_";

const KEYS = {
  plan: `${PREFIX}plan`,
  logs: `${PREFIX}logs`,
  theme: `${PREFIX}theme`,
  sessions: `${PREFIX}sessions`,
  profile: `${PREFIX}profile`,
  history: `${PREFIX}history`,
  monthData: `${PREFIX}month_data`,
};

/* ── Helpers ──────────────────────────────────────────────────── */

function getUserId() {
  // Supabase stores the session in localStorage; read it synchronously
  try {
    const sessionKey = Object.keys(localStorage).find(k => k.startsWith("sb-") && k.endsWith("-auth-token"));
    if (!sessionKey) return null;
    const raw = localStorage.getItem(sessionKey);
    const parsed = JSON.parse(raw);
    return parsed?.user?.id ?? null;
  } catch {
    return null;
  }
}

/** Fire-and-forget Supabase upsert. Errors are silently swallowed. */
function cloudUpsert(table, data, keyCol = "user_id") {
  if (isDemoMode() || isTestMode()) return; // Skip cloud sync in demo/test mode
  const uid = getUserId();
  if (!uid) return;
  supabase
    .from(table)
    .upsert({ [keyCol]: uid, ...data, updated_at: new Date().toISOString() })
    .then(({ error }) => { if (error) console.warn(`[atlas] cloud sync ${table}:`, error.message); });
}

/* ── Plan ─────────────────────────────────────────────────────── */

export function hasSavedPlan() {
  try {
    return localStorage.getItem(KEYS.plan) !== null;
  } catch {
    return false;
  }
}

export function loadPlan(fallback) {
  try {
    const raw = localStorage.getItem(KEYS.plan);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function savePlan(plan) {
  try {
    localStorage.setItem(KEYS.plan, JSON.stringify(plan));
  } catch {
    // Silently fail (e.g. quota exceeded in private browsing).
  }
  cloudUpsert("plans", { data: plan });
}

/* ── Workout Logs ─────────────────────────────────────────────── */

export function loadWorkoutLogs() {
  try {
    const raw = localStorage.getItem(KEYS.logs);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveWorkoutLogs(logs) {
  try {
    localStorage.setItem(KEYS.logs, JSON.stringify(logs));
  } catch {
    // Silently fail.
  }
  cloudUpsert("workout_logs", { data: logs });
}


/**
 * Workout log key — uses stable workoutId when available, falls back to
 * legacy planId:dayNum format for backward compatibility.
 */
export function getWorkoutLogKey(workoutIdOrPlanId, dayNum) {
  if (dayNum === undefined) {
    // New format: workoutId is the key
    return workoutIdOrPlanId;
  }
  // Legacy format: planId:dayNum
  const pid = workoutIdOrPlanId || "legacy";
  return `${pid}:${dayNum}`;
}

export function migrateLegacyWorkoutLog(dayNum, planId, logs) {
  const legacyKey = String(dayNum);
  const scopedKey = getWorkoutLogKey(planId, dayNum);
  if (!logs[scopedKey] && logs[legacyKey]) {
    const migrated = { ...logs, [scopedKey]: logs[legacyKey] };
    delete migrated[legacyKey];
    return migrated;
  }
  return logs;
}

/* ── Month Data (persisted schedule with stable workoutIds) ───── */

export function loadMonthData() {
  try {
    const raw = localStorage.getItem(KEYS.monthData);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    // Rehydrate date strings back into Date objects
    if (parsed && Array.isArray(parsed)) {
      parsed.forEach(week => {
        if (week.days) {
          week.days.forEach(day => {
            if (day.date && !(day.date instanceof Date)) {
              day.date = new Date(day.date);
            }
          });
        }
      });
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveMonthData(monthData) {
  try {
    localStorage.setItem(KEYS.monthData, JSON.stringify(monthData));
  } catch { /* */ }
  cloudUpsert("month_data", { data: monthData });
}

/**
 * One-time migration: convert logs keyed by planId:dayNum to workoutId keys.
 * Call on first load after monthData gets workoutIds.
 * Returns true if any migration was performed.
 */
export function migrateLogsToWorkoutIds(monthData, planId) {
  const logs = loadWorkoutLogs();
  const migrated = { ...logs };
  let changed = false;

  monthData.forEach(week => {
    week.days.forEach(day => {
      if (day.isRest || !day.workoutId) return;
      // Already migrated if the workoutId key exists
      if (migrated[day.workoutId]) return;

      // Try planId:dayNum key
      const scopedKey = `${planId}:${day.dayNum}`;
      // Try bare dayNum key (very old format)
      const legacyKey = String(day.dayNum);

      if (migrated[scopedKey] && Object.keys(migrated[scopedKey]).length > 0) {
        migrated[day.workoutId] = migrated[scopedKey];
        delete migrated[scopedKey];
        changed = true;
      } else if (migrated[legacyKey] && Object.keys(migrated[legacyKey]).length > 0) {
        migrated[day.workoutId] = migrated[legacyKey];
        delete migrated[legacyKey];
        changed = true;
      }
    });
  });

  if (changed) {
    saveWorkoutLogs(migrated);
  }
  return changed;
}

/**
 * Check if monthData has workoutIds (i.e., has been built with the new format).
 */
export function monthDataHasWorkoutIds(monthData) {
  if (!monthData || !monthData.length) return false;
  return monthData.some(week =>
    week.days.some(day => !day.isRest && day.workoutId)
  );
}

/* ── Workout History (persists across plan switches) ──────────── */

export function loadWorkoutHistory() {
  try {
    const raw = localStorage.getItem(KEYS.history);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveWorkoutHistory(history) {
  try {
    localStorage.setItem(KEYS.history, JSON.stringify(history));
  } catch { /* */ }
  cloudUpsert("workout_history", { data: history });
}

/**
 * Archive current workout logs into history before switching plans.
 * Each entry: { planId, splitName, archivedAt, logs: { dayKey: logData } }
 */
export function archiveCurrentLogs(planId, splitName) {
  const logs = loadWorkoutLogs();
  // Collect workoutIds from the persisted monthData to identify current plan's logs
  const currentWorkoutIds = new Set();
  const savedMonth = loadMonthData();
  if (savedMonth) {
    savedMonth.forEach(week => {
      week.days.forEach(day => {
        if (day.workoutId) currentWorkoutIds.add(day.workoutId);
      });
    });
  }

  // Separate this plan's logs from others
  const planLogs = {};
  const remainingLogs = {};
  Object.entries(logs).forEach(([key, data]) => {
    if (key.startsWith(`${planId}:`) || currentWorkoutIds.has(key)) {
      planLogs[key] = data;
    } else {
      remainingLogs[key] = data;
    }
  });
  if (Object.keys(planLogs).length === 0) return;

  const history = loadWorkoutHistory();
  history.push({
    planId,
    splitName: splitName || "Unknown Plan",
    archivedAt: new Date().toISOString(),
    logs: planLogs,
  });
  saveWorkoutHistory(history);
  // Remove archived keys from active logs
  saveWorkoutLogs(remainingLogs);
  // Clear persisted monthData since we're switching plans
  try { localStorage.removeItem(KEYS.monthData); } catch {}
}

/* ── Session Metadata ─────────────────────────────────────────── */

export function loadSessionMeta(dayKey) {
  try {
    const raw = localStorage.getItem(KEYS.sessions);
    const all = raw ? JSON.parse(raw) : {};
    return all[dayKey] || null;
  } catch {
    return null;
  }
}

export function saveSessionMeta(dayKey, meta) {
  let all;
  try {
    const raw = localStorage.getItem(KEYS.sessions);
    all = raw ? JSON.parse(raw) : {};
    if (meta === null) {
      delete all[dayKey];
    } else {
      all[dayKey] = meta;
    }
    localStorage.setItem(KEYS.sessions, JSON.stringify(all));
  } catch {
    return; // Silently fail.
  }
  cloudUpsert("session_meta", { data: all });
}

/* ── Profile ─────────────────────────────────────────────────── */

export const DEFAULT_PROFILE = {
  displayName: "",
  age: null,
  sex: null,
  heightCm: null,
  weightKg: null,
  unitPreference: "imperial",
  experienceLevel: null,
  primaryGoal: null,
  secondaryGoals: [],
  trainingDaysPerWeek: null,
  sessionDuration: null,
  equipment: [],
  injuries: [],
  focusMuscles: [],
  onboardingCompleted: false,
};

export function loadProfile() {
  try {
    const raw = localStorage.getItem(KEYS.profile);
    return raw ? { ...DEFAULT_PROFILE, ...JSON.parse(raw) } : { ...DEFAULT_PROFILE };
  } catch {
    return { ...DEFAULT_PROFILE };
  }
}

export function saveProfile(profile) {
  try {
    localStorage.setItem(KEYS.profile, JSON.stringify(profile));
  } catch {
    // Silently fail.
  }
  cloudUpsert("profiles", { profile_data: profile }, "id");
}

export function isOnboardingComplete() {
  try {
    const raw = localStorage.getItem(KEYS.profile);
    if (!raw) return false;
    return JSON.parse(raw).onboardingCompleted === true;
  } catch {
    return false;
  }
}

/* ── Theme ────────────────────────────────────────────────────── */

export function loadTheme(fallback) {
  try {
    return localStorage.getItem(KEYS.theme) || fallback;
  } catch {
    return fallback;
  }
}

export function saveTheme(mode) {
  try {
    localStorage.setItem(KEYS.theme, mode);
  } catch {
    // Silently fail.
  }
  // Sync theme to profiles table
  if (isDemoMode()) return;
  const uid = getUserId();
  if (uid && supabase) {
    supabase
      .from("profiles")
      .update({ theme: mode })
      .eq("id", uid)
      .then(({ error }) => { if (error) console.warn("[atlas] cloud sync theme:", error.message); });
  }
}

/* ── Dismissed Shifts (skip re-prompting for declined reschedules) ── */

const DISMISSED_KEY = `${PREFIX}dismissed_shifts`;

export function loadDismissedShifts() {
  try {
    const raw = localStorage.getItem(DISMISSED_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveDismissedShifts(shifts) {
  try {
    localStorage.setItem(DISMISSED_KEY, JSON.stringify(shifts));
  } catch { /* */ }
  cloudUpsert("dismissed_shifts", { data: shifts });
}

/** Prune dismissed shift IDs that don't belong to the current plan or reference
 *  dayNums no longer present in monthData. Returns the pruned array if anything
 *  changed, or null if no pruning was needed. */
export function pruneDismissedShifts(currentPlanId, monthData) {
  const all = loadDismissedShifts();
  if (all.length === 0) return null;
  // Collect valid dayNums from current month
  const validDayNums = new Set();
  monthData.forEach(w => w.days.forEach(d => { if (!d.isRest) validDayNums.add(d.dayNum); }));
  const pruned = all.filter(id => {
    if (!id.startsWith(currentPlanId + ":")) return false;
    const dayNum = Number(id.split(":")[1]);
    return validDayNums.has(dayNum);
  });
  if (pruned.length !== all.length) {
    saveDismissedShifts(pruned);
    return pruned;
  }
  return null;
}

/* ── Time Off ────────────────────────────────────────────────── */

const TIMEOFF_KEY = `${PREFIX}timeoff`;

export function loadTimeOff() {
  try {
    const raw = localStorage.getItem(TIMEOFF_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveTimeOff(ranges) {
  try {
    localStorage.setItem(TIMEOFF_KEY, JSON.stringify(ranges));
  } catch { /* */ }
  cloudUpsert("time_off", { data: ranges });
}

/* ── Demo Mode ───────────────────────────────────────────────── */

const DEMO_KEY = `${PREFIX}demo`;

export function isDemoMode() {
  try { return localStorage.getItem(DEMO_KEY) === "true"; } catch { return false; }
}

export function exitDemoMode() {
  // Clear all atlas data seeded by demo
  Object.values(KEYS).forEach(k => { try { localStorage.removeItem(k); } catch {} });
  try { localStorage.removeItem(DEMO_KEY); } catch {}
  try { localStorage.removeItem(DISMISSED_KEY); } catch {}
}

export function seedDemoData() {
  // Mark demo mode
  try { localStorage.setItem(DEMO_KEY, "true"); } catch {}

  // Seed a completed profile
  const demoProfile = {
    displayName: "Alex",
    age: 28,
    sex: "male",
    heightCm: 178,
    weightKg: 80,
    unitPreference: "imperial",
    experienceLevel: "intermediate",
    primaryGoal: "hypertrophy",
    secondaryGoals: ["strength"],
    trainingDaysPerWeek: 4,
    sessionDuration: "60min",
    equipment: ["barbell", "dumbbell", "cable", "machine"],
    injuries: [],
    focusMuscles: ["chest", "back"],
    onboardingCompleted: true,
  };
  try { localStorage.setItem(KEYS.profile, JSON.stringify(demoProfile)); } catch {}

  // Seed an Upper/Lower plan (already built with exercises)
  const demoPlan = buildPlanFromPreset("upper_lower");
  try { localStorage.setItem(KEYS.plan, JSON.stringify(demoPlan)); } catch {}

  return { profile: demoProfile, plan: demoPlan };
}

/* ── Cloud Sync (called on login) ─────────────────────────────── */

/**
 * Pull all user data from Supabase and populate localStorage.
 * Returns the cloud theme (or null) so App can apply it.
 */
export async function pullFromCloud(userId) {
  if (!supabase) return null;
  const results = await Promise.allSettled([
    supabase.from("profiles").select("theme, profile_data").eq("id", userId).single(),
    supabase.from("plans").select("data").eq("user_id", userId).single(),
    supabase.from("workout_logs").select("data").eq("user_id", userId).single(),
    supabase.from("session_meta").select("data").eq("user_id", userId).single(),
    supabase.from("dismissed_shifts").select("data").eq("user_id", userId).single(),
    supabase.from("month_data").select("data").eq("user_id", userId).single(),
    supabase.from("workout_history").select("data").eq("user_id", userId).single(),
    supabase.from("time_off").select("data").eq("user_id", userId).single(),
  ]);

  let cloudTheme = null;

  // Profile / theme
  if (results[0].status === "fulfilled" && results[0].value.data) {
    cloudTheme = results[0].value.data.theme;
    if (cloudTheme) {
      try { localStorage.setItem(KEYS.theme, cloudTheme); } catch {}
    }
    // Profile data
    const profileData = results[0].value.data.profile_data;
    if (profileData) {
      try { localStorage.setItem(KEYS.profile, JSON.stringify(profileData)); } catch {}
    }
  }

  // Plan
  if (results[1].status === "fulfilled" && results[1].value.data?.data) {
    try { localStorage.setItem(KEYS.plan, JSON.stringify(results[1].value.data.data)); } catch {}
  }

  // Workout logs
  if (results[2].status === "fulfilled" && results[2].value.data?.data) {
    try { localStorage.setItem(KEYS.logs, JSON.stringify(results[2].value.data.data)); } catch {}
  }

  // Session meta
  if (results[3].status === "fulfilled" && results[3].value.data?.data) {
    try { localStorage.setItem(KEYS.sessions, JSON.stringify(results[3].value.data.data)); } catch {}
  }

  // Dismissed shifts
  if (results[4].status === "fulfilled" && results[4].value.data?.data) {
    try { localStorage.setItem(DISMISSED_KEY, JSON.stringify(results[4].value.data.data)); } catch {}
  }

  // Month data (persisted schedule with workoutIds)
  if (results[5].status === "fulfilled" && results[5].value.data?.data) {
    try { localStorage.setItem(KEYS.monthData, JSON.stringify(results[5].value.data.data)); } catch {}
  }

  // Workout history
  if (results[6].status === "fulfilled" && results[6].value.data?.data) {
    try { localStorage.setItem(KEYS.history, JSON.stringify(results[6].value.data.data)); } catch {}
  }

  // Time off
  if (results[7].status === "fulfilled" && results[7].value.data?.data) {
    try { localStorage.setItem(TIMEOFF_KEY, JSON.stringify(results[7].value.data.data)); } catch {}
  }

  return cloudTheme;
}

/**
 * Push all localStorage data to Supabase (called on first login to seed cloud).
 */
export async function pushToCloud(userId) {
  if (!supabase) return;
  const plan = loadPlan(null);
  const logs = loadWorkoutLogs();
  const theme = loadTheme("dark");
  const profile = loadProfile();
  let sessions = {};
  try { const raw = localStorage.getItem(KEYS.sessions); sessions = raw ? JSON.parse(raw) : {}; } catch {}
  const dismissedShifts = loadDismissedShifts();
  const history = loadWorkoutHistory();
  const timeOff = loadTimeOff();

  let monthDataLocal = null;
  try { const raw = localStorage.getItem(KEYS.monthData); monthDataLocal = raw ? JSON.parse(raw) : null; } catch {}

  await Promise.allSettled([
    supabase.from("profiles").upsert({ id: userId, theme, profile_data: profile }),
    plan ? supabase.from("plans").upsert({ user_id: userId, data: plan, updated_at: new Date().toISOString() }) : Promise.resolve(),
    Object.keys(logs).length > 0 ? supabase.from("workout_logs").upsert({ user_id: userId, data: logs, updated_at: new Date().toISOString() }) : Promise.resolve(),
    Object.keys(sessions).length > 0 ? supabase.from("session_meta").upsert({ user_id: userId, data: sessions, updated_at: new Date().toISOString() }) : Promise.resolve(),
    dismissedShifts.length > 0 ? supabase.from("dismissed_shifts").upsert({ user_id: userId, data: dismissedShifts, updated_at: new Date().toISOString() }) : Promise.resolve(),
    monthDataLocal ? supabase.from("month_data").upsert({ user_id: userId, data: monthDataLocal, updated_at: new Date().toISOString() }) : Promise.resolve(),
    history.length > 0 ? supabase.from("workout_history").upsert({ user_id: userId, data: history, updated_at: new Date().toISOString() }) : Promise.resolve(),
    timeOff.length > 0 ? supabase.from("time_off").upsert({ user_id: userId, data: timeOff, updated_at: new Date().toISOString() }) : Promise.resolve(),
  ]);
}
