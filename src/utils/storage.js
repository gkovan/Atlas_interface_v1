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

/** Track local write timestamps so pullFromCloud can avoid overwriting newer local data. */
function setLocalWriteTs(key) {
  try { localStorage.setItem(`${key}__ts`, new Date().toISOString()); } catch {}
}
function getLocalWriteTs(key) {
  try { return localStorage.getItem(`${key}__ts`) || null; } catch { return null; }
}
function clearLocalWriteTs(key) {
  try { localStorage.removeItem(`${key}__ts`); } catch {}
}

/** Returns true if cloudTs is newer than localTs, or localTs doesn't exist. */
function isCloudNewer(localTsKey, cloudTs) {
  if (!cloudTs) return false;
  const localTs = getLocalWriteTs(localTsKey);
  if (!localTs) return true; // No local timestamp → cloud wins
  return new Date(cloudTs) >= new Date(localTs);
}

/** Fire-and-forget Supabase upsert. Errors are silently swallowed. */
function cloudUpsert(table, data, keyCol = "user_id") {
  if (isDemoMode() || isTestMode()) return; // Skip cloud sync in demo/test mode
  const uid = getUserId();
  if (!uid) return;
  const ts = new Date().toISOString();
  supabase
    .from(table)
    .upsert({ [keyCol]: uid, ...data, updated_at: ts })
    .then(({ error }) => {
      if (error) console.warn(`[atlas] cloud sync ${table}:`, error.message);
    });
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
    setLocalWriteTs(KEYS.plan);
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
    setLocalWriteTs(KEYS.logs);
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
    setLocalWriteTs(KEYS.monthData);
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
    setLocalWriteTs(KEYS.history);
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
    setLocalWriteTs(KEYS.sessions);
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
  // Intent fork: "has_plan" | "explore" | "skip" | null
  onboardingIntent: null,
  // Flexible day range: { min: 3, max: 4 }
  dayRange: null,
  // Per-day availability: { mon: "available", tue: "maybe", wed: "unavailable", ... }
  dayAvailability: null,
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
    setLocalWriteTs(KEYS.profile);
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
    setLocalWriteTs(DISMISSED_KEY);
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
    setLocalWriteTs(TIMEOFF_KEY);
  } catch { /* */ }
  cloudUpsert("time_off", { data: ranges });
}

/* ── Demo Mode ───────────────────────────────────────────────── */

const DEMO_KEY = `${PREFIX}demo`;

export function isDemoMode() {
  try { return localStorage.getItem(DEMO_KEY) === "true"; } catch { return false; }
}

export function exitDemoMode() {
  // Clear all atlas data seeded by demo (including write timestamps)
  Object.values(KEYS).forEach(k => {
    try { localStorage.removeItem(k); } catch {}
    try { localStorage.removeItem(`${k}__ts`); } catch {}
  });
  try { localStorage.removeItem(DEMO_KEY); } catch {}
  try { localStorage.removeItem(DISMISSED_KEY); } catch {}
  try { localStorage.removeItem(`${DISMISSED_KEY}__ts`); } catch {}
  try { localStorage.removeItem(`${TIMEOFF_KEY}__ts`); } catch {}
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
 * Uses local write timestamps to avoid overwriting newer local data with stale
 * cloud data (e.g. when a fire-and-forget cloudUpsert didn't complete before reload).
 * Any locally-newer data is re-pushed to the cloud after the pull.
 * Returns the cloud theme (or null) so App can apply it.
 */
export async function pullFromCloud(userId) {
  if (!supabase) return null;
  const results = await Promise.allSettled([
    supabase.from("profiles").select("theme, profile_data, updated_at").eq("id", userId).single(),
    supabase.from("plans").select("data, updated_at").eq("user_id", userId).single(),
    supabase.from("workout_logs").select("data, updated_at").eq("user_id", userId).single(),
    supabase.from("session_meta").select("data, updated_at").eq("user_id", userId).single(),
    supabase.from("dismissed_shifts").select("data, updated_at").eq("user_id", userId).single(),
    supabase.from("month_data").select("data, updated_at").eq("user_id", userId).single(),
    supabase.from("workout_history").select("data, updated_at").eq("user_id", userId).single(),
    supabase.from("time_off").select("data, updated_at").eq("user_id", userId).single(),
  ]);

  let cloudTheme = null;
  // Track which tables have locally-newer data that needs re-pushing
  const localNewer = [];

  // Helper: only overwrite localStorage if cloud is newer than local write timestamp
  const mergeToLocal = (localKey, cloudData, cloudTs) => {
    if (!cloudData) return;
    if (isCloudNewer(localKey, cloudTs)) {
      try {
        localStorage.setItem(localKey, JSON.stringify(cloudData));
        clearLocalWriteTs(localKey); // Cloud is authoritative now
      } catch {}
    } else {
      // Local data is newer — needs re-pushing to cloud
      localNewer.push(localKey);
    }
  };

  // Profile / theme (profiles table uses "id" as key col, has no updated_at in same format)
  if (results[0].status === "fulfilled" && results[0].value.data) {
    const row = results[0].value.data;
    cloudTheme = row.theme;
    if (cloudTheme) {
      try { localStorage.setItem(KEYS.theme, cloudTheme); } catch {}
    }
    if (row.profile_data) {
      mergeToLocal(KEYS.profile, row.profile_data, row.updated_at);
    }
  }

  // Plan
  if (results[1].status === "fulfilled" && results[1].value.data) {
    const row = results[1].value.data;
    mergeToLocal(KEYS.plan, row.data, row.updated_at);
  }

  // Workout logs
  if (results[2].status === "fulfilled" && results[2].value.data) {
    const row = results[2].value.data;
    mergeToLocal(KEYS.logs, row.data, row.updated_at);
  }

  // Session meta
  if (results[3].status === "fulfilled" && results[3].value.data) {
    const row = results[3].value.data;
    mergeToLocal(KEYS.sessions, row.data, row.updated_at);
  }

  // Dismissed shifts
  if (results[4].status === "fulfilled" && results[4].value.data) {
    const row = results[4].value.data;
    mergeToLocal(DISMISSED_KEY, row.data, row.updated_at);
  }

  // Month data (persisted schedule with workoutIds)
  if (results[5].status === "fulfilled" && results[5].value.data) {
    const row = results[5].value.data;
    mergeToLocal(KEYS.monthData, row.data, row.updated_at);
  }

  // Workout history
  if (results[6].status === "fulfilled" && results[6].value.data) {
    const row = results[6].value.data;
    mergeToLocal(KEYS.history, row.data, row.updated_at);
  }

  // Time off
  if (results[7].status === "fulfilled" && results[7].value.data) {
    const row = results[7].value.data;
    mergeToLocal(TIMEOFF_KEY, row.data, row.updated_at);
  }

  // Re-push any locally-newer data to cloud so it doesn't get lost
  if (localNewer.length > 0) {
    const pushPromises = [];
    const ts = new Date().toISOString();
    for (const key of localNewer) {
      try {
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        const data = JSON.parse(raw);
        if (key === KEYS.profile) {
          pushPromises.push(supabase.from("profiles").upsert({ id: userId, profile_data: data, updated_at: ts }));
        } else if (key === KEYS.plan) {
          pushPromises.push(supabase.from("plans").upsert({ user_id: userId, data, updated_at: ts }));
        } else if (key === KEYS.logs) {
          pushPromises.push(supabase.from("workout_logs").upsert({ user_id: userId, data, updated_at: ts }));
        } else if (key === KEYS.sessions) {
          pushPromises.push(supabase.from("session_meta").upsert({ user_id: userId, data, updated_at: ts }));
        } else if (key === DISMISSED_KEY) {
          pushPromises.push(supabase.from("dismissed_shifts").upsert({ user_id: userId, data, updated_at: ts }));
        } else if (key === KEYS.monthData) {
          pushPromises.push(supabase.from("month_data").upsert({ user_id: userId, data, updated_at: ts }));
        } else if (key === KEYS.history) {
          pushPromises.push(supabase.from("workout_history").upsert({ user_id: userId, data, updated_at: ts }));
        } else if (key === TIMEOFF_KEY) {
          pushPromises.push(supabase.from("time_off").upsert({ user_id: userId, data, updated_at: ts }));
        }
      } catch {}
    }
    if (pushPromises.length > 0) {
      await Promise.allSettled(pushPromises).then(results => {
        results.forEach((r, i) => {
          if (r.status === "fulfilled" && r.value?.error) {
            console.warn(`[atlas] re-push ${localNewer[i]}:`, r.value.error.message);
          }
        });
        // Clear local write timestamps after successful re-push
        localNewer.forEach(key => clearLocalWriteTs(key));
      });
    }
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
