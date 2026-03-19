import { EXERCISES, EXERCISE_DEFAULTS, getExDefault } from "../data/exercise-data.js";
import { SPLIT_PRESETS } from "../data/split-presets.js";
import { calcGoalPcts } from "./helpers.js";
import { getPlanEngineThresholds } from "../data/rules-knowledge-base.js";

const PLAN_THRESHOLDS = getPlanEngineThresholds();

/** Generate a stable workout identity. */
function generateWorkoutId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return "wk_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 10);
}

export function createPlanId() {
  return `plan_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function clonePlan(plan) {
  if (typeof structuredClone === "function") return structuredClone(plan);
  return JSON.parse(JSON.stringify(plan));
}

export function ensurePlanId(plan) {
  if (!plan) return plan;
  return plan.planId ? plan : { ...plan, planId: createPlanId() };
}

function parseStartDate(startDate) {
  if (!startDate) return null;
  if (startDate instanceof Date) return startDate;
  if (typeof startDate === "string") {
    const m = startDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }
  const parsed = new Date(startDate);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function buildMonthFromPlan(plan) {
  const wt = plan.weekTemplate || [];
  const weeks = plan.weeks || 4;
  const progressRate = plan.progressRate || 2.5;
  const startDate = parseStartDate(plan.startDate) || new Date();
  // Align to this week's Monday (so the current week is always visible)
  if (!plan.startDate) { const dayBack = (startDate.getDay() + 6) % 7; startDate.setDate(startDate.getDate() - dayBack); }

  return Array.from({ length: weeks }, (_, wi) => {
    const overloadFactor = 1 + wi * (progressRate / 100);
    return {
      weekNum: wi + 1,
      label: wi === weeks - 1 && weeks > 2 ? `Week ${wi + 1} (Taper)` : `Week ${wi + 1}`,
      days: wt.map((day, di) => {
        const isRest = day.isRest || (!day.exercises.length && day.label === "Rest");
        const exercises = isRest ? [] : day.exercises.map(entry => {
          const exId = typeof entry === "string" ? entry : entry.id;
          const sd = entry.setDetails || (EXERCISE_DEFAULTS[exId] ? Array.from({ length: EXERCISE_DEFAULTS[exId].sets }, () => ({ reps: EXERCISE_DEFAULTS[exId].reps, weight: EXERCISE_DEFAULTS[exId].weight })) : [{ reps: 10, weight: 0 }]);
          const ex = {
            exercise_id: exId,
            sets: sd.map(s => ({
              r: s.reps,
              w: s.weight > 0 ? Math.round(s.weight * overloadFactor / 5) * 5 : 0,
            })),
          };
          if (entry.supersetGroup != null) ex.supersetGroup = entry.supersetGroup;
          if (entry.supersetStartSet != null) ex.supersetStartSet = entry.supersetStartSet;
          if (entry.supersetOrder) ex.supersetOrder = entry.supersetOrder;
          return ex;
        });
        return {
          dayNum: wi * 7 + di + 1,
          workoutId: isRest ? null : generateWorkoutId(),
          date: new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + wi * 7 + di),
          label: isRest ? "Rest" : day.label,
          isRest,
          exercises,
        };
      }),
    };
  });
}

/* ── Build a plan object from a preset key ────────────────── */

export function buildPlanFromPreset(key) {
  const preset = SPLIT_PRESETS[key];
  if (!preset) return null;

  const weekTemplate = preset.weekTemplate.map(d => ({
    ...d,
    isRest: d.isRest || (!d.exercises.length && d.label === "Rest"),
    exercises: d.exercises.map(exId => getExDefault(exId)),
  }));

  const trainingSequence = weekTemplate.filter(d => !d.isRest);

  return {
    planId: createPlanId(),
    splitKey: key,
    splitName: preset.name,
    weekTemplate,
    trainingSequence,
    cycleLength: preset.cycleLength || trainingSequence.length,
    weeks: 4,
    progressRate: PLAN_THRESHOLDS.progressRate,
  };
}

/* ── Build a plan object from a template object ────────────── */

export function buildPlanFromTemplate(template) {
  const weekTemplate = template.weekTemplate.map(d => ({
    ...d,
    isRest: d.isRest || (!d.exercises.length && d.label === "Rest"),
    exercises: d.exercises.map(exId => getExDefault(exId)),
  }));
  const trainingSequence = weekTemplate.filter(d => !d.isRest);
  return {
    planId: createPlanId(),
    splitKey: template.key,
    splitName: template.name,
    weekTemplate,
    trainingSequence,
    cycleLength: trainingSequence.length,
    weeks: 4,
    progressRate: PLAN_THRESHOLDS.progressRate,
  };
}

export const DEFAULT_PLAN = buildPlanFromPreset("ppl");

/* ── Empty plan skeleton (no preset loaded) ─────────────────── */

export const EMPTY_PLAN = {
  planId: null,
  splitKey: null,
  splitName: "",
  weekTemplate: Array(7).fill(null).map(() => ({ label: "Rest", isRest: true, exercises: [] })),
  trainingSequence: [],
  cycleLength: 0,
  weeks: 4,
  progressRate: PLAN_THRESHOLDS.progressRate,
};

/* ── Rank plans for recommendation ──────────────────────────── */

export function rankPlans(profile, presets, templates) {
  const { dayRange, experienceLevel, primaryGoal, equipment } = profile;
  const minDays = dayRange?.min || profile.trainingDaysPerWeek || 3;
  const maxDays = dayRange?.max || profile.trainingDaysPerWeek || 5;

  const candidates = [];

  // Add presets (except custom)
  Object.entries(presets).forEach(([key, preset]) => {
    if (key === "custom") return;
    candidates.push({
      type: "preset",
      key,
      name: preset.name,
      daysPerWeek: preset.daysPerWeek,
      tags: preset.tags,
      description: preset.description,
      difficulty: preset.tags.find(t => ["beginner", "intermediate", "advanced", "beginner-intermediate", "intermediate-advanced"].includes(t)) || "intermediate",
    });
  });

  // Add templates
  templates.forEach(tmpl => {
    candidates.push({
      type: "template",
      key: tmpl.key,
      name: tmpl.name,
      author: tmpl.author,
      daysPerWeek: tmpl.daysPerWeek,
      tags: tmpl.tags,
      description: tmpl.description,
      difficulty: tmpl.difficulty || "intermediate",
    });
  });

  // Score each candidate
  const scored = candidates.map(c => {
    let score = 0;

    // Day fit: within range = +40, adjacent = +15, else 0
    if (c.daysPerWeek >= minDays && c.daysPerWeek <= maxDays) score += 40;
    else if (c.daysPerWeek === minDays - 1 || c.daysPerWeek === maxDays + 1) score += 15;

    // Experience match
    const expMap = { beginner: 1, "beginner-intermediate": 1.5, intermediate: 2, "intermediate-advanced": 2.5, advanced: 3 };
    const userExp = expMap[experienceLevel] || 2;
    const planExp = expMap[c.difficulty] || 2;
    const expDiff = Math.abs(userExp - planExp);
    score += Math.max(0, 25 - expDiff * 12);

    // Goal alignment
    if (primaryGoal && c.tags.includes(primaryGoal)) score += 20;
    if (primaryGoal === "hypertrophy" && c.tags.includes("hypertrophy")) score += 5;
    if (primaryGoal === "strength" && c.tags.includes("strength")) score += 5;

    // Prefer templates with authors (proven programs)
    if (c.author) score += 5;

    return { ...c, score };
  });

  // Sort descending, take top 3
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 3);
}

/* ── Redistribute training sequence across training slots ── */

export function redistributeTrainingDays(plan) {
  const wt = plan.weekTemplate || [];
  const seq = plan.trainingSequence || [];
  const trainingPositions = [];
  wt.forEach((d, i) => { if (!d.isRest) trainingPositions.push(i); });

  const rebuilt = wt.map((d, i) => {
    if (d.isRest) return { ...d, label: "Rest", exercises: [] };
    const seqIdx = trainingPositions.indexOf(i);
    if (seqIdx < seq.length) {
      return { ...seq[seqIdx], isRest: false };
    }
    // More training slots than sequence entries (custom — grow)
    const letter = String.fromCharCode(65 + seqIdx);
    return { label: `Training ${letter}`, isRest: false, exercises: [] };
  });

  return rebuilt;
}

export function getGapSuggestions(weekTemplate, count = 3) {
  const vol = {};
  weekTemplate.forEach(day => {
    if (day.isRest || !day.exercises.length) return;
    day.exercises.forEach(entry => {
      const exId = typeof entry === "string" ? entry : entry.id;
      const sets = entry.setDetails ? entry.setDetails.length : 3;
      const ex = EXERCISES[exId]; if (!ex) return;
      ex.muscles.forEach(m => { vol[m.name] = (vol[m.name] || 0) + sets * m.contribution; });
    });
  });
  const goals = calcGoalPcts(vol);
  const gaps = Object.entries(goals).filter(([, d]) => d.pct < PLAN_THRESHOLDS.gapThreshold * 100).sort((a, b) => a[1].pct - b[1].pct);
  if (!gaps.length) return [];
  const underserved = gaps.slice(0, 5).map(([m]) => m);
  const alreadyUsed = new Set();
  weekTemplate.forEach(d => d.exercises.forEach(e => alreadyUsed.add(typeof e === "string" ? e : e.id)));
  return Object.entries(EXERCISES).map(([id, ex]) => {
    let score = 0;
    ex.muscles.forEach(m => { if (underserved.includes(m.name)) score += m.contribution * (m.role === "direct" ? 3 : 1); });
    return { id, ...ex, score, directMuscles: ex.muscles.filter(m => m.role === "direct").map(m => m.name), isNew: !alreadyUsed.has(id) };
  }).filter(c => c.score > 0).sort((a, b) => a.isNew !== b.isNew ? (a.isNew ? -1 : 1) : b.score - a.score).slice(0, count);
}

/* ── Shift entire plan forward from a missed workout ────────── */

export function shiftMissedWorkout(monthData, missedWeekIdx, missedDayIdx) {
  // Deep clone to avoid mutation
  const updated = monthData.map(w => ({
    ...w,
    days: w.days.map(d => ({ ...d })),
  }));

  const missedDay = updated[missedWeekIdx].days[missedDayIdx];
  if (!missedDay || missedDay.isRest) return { monthData: updated, shiftedCount: 0 };

  // Flatten all days from missed day onward into a linear list
  const tail = [];
  for (let wi = missedWeekIdx; wi < updated.length; wi++) {
    const startDi = wi === missedWeekIdx ? missedDayIdx : 0;
    for (let di = startDi; di < updated[wi].days.length; di++) {
      tail.push({ wi, di });
    }
  }

  if (tail.length <= 1) return { monthData: updated, shiftedCount: 0 };

  // Save the workout content (label, exercises, isRest, workoutId) for each slot
  const contents = tail.map(({ wi, di }) => {
    const d = updated[wi].days[di];
    return { label: d.label, isRest: d.isRest, exercises: d.exercises, workoutId: d.workoutId, supersetGroup: d.supersetGroup };
  });

  // Mark the missed day as rest
  const missedSlot = tail[0];
  updated[missedSlot.wi].days[missedSlot.di] = {
    dayNum: missedDay.dayNum,
    workoutId: null, // rest days have no workout identity
    date: missedDay.date,
    label: "Rest",
    isRest: true,
    exercises: [],
    wasSkipped: true,
  };

  // Shift each subsequent day's content forward by one position
  // Day at tail[1] gets contents[0] (the missed workout), tail[2] gets contents[1], etc.
  // workoutId moves WITH the content so logs stay attached to the correct workout.
  let shiftedCount = 0;
  for (let i = 1; i < tail.length; i++) {
    const { wi, di } = tail[i];
    const slot = updated[wi].days[di];
    const prev = contents[i - 1]; // content that was at the previous position
    updated[wi].days[di] = {
      dayNum: slot.dayNum,
      date: slot.date,
      workoutId: prev.workoutId, // follows the workout, not the slot
      label: prev.label,
      isRest: prev.isRest,
      exercises: prev.exercises,
      shiftedFrom: { originalDate: updated[missedSlot.wi].days[missedSlot.di].date },
    };
    shiftedCount++;
  }

  // The last day's original content is dropped (falls off the end)
  return { monthData: updated, shiftedCount };
}

/* ── Apply time-off: mark days as rest, shift remaining forward ── */

export function applyTimeOff(monthData, fromDate, toDate) {
  const from = new Date(fromDate); from.setHours(0, 0, 0, 0);
  const to = new Date(toDate); to.setHours(0, 0, 0, 0);

  let updated = monthData.map(w => ({
    ...w,
    days: w.days.map(d => ({ ...d })),
  }));

  // Find the first training day inside the time-off window
  let firstAffectedWi = -1, firstAffectedDi = -1;
  const timeOffDayCount = [];

  updated.forEach((week, wi) => {
    week.days.forEach((day, di) => {
      const d = new Date(day.date); d.setHours(0, 0, 0, 0);
      if (d >= from && d <= to) {
        if (!day.isRest && firstAffectedWi === -1) {
          firstAffectedWi = wi;
          firstAffectedDi = di;
        }
        if (!day.isRest) timeOffDayCount.push({ wi, di });
      }
    });
  });

  if (timeOffDayCount.length === 0) return updated; // no training days affected

  // Flatten all days from the first affected training day onward
  const tail = [];
  for (let wi = firstAffectedWi; wi < updated.length; wi++) {
    const startDi = wi === firstAffectedWi ? firstAffectedDi : 0;
    for (let di = startDi; di < updated[wi].days.length; di++) {
      tail.push({ wi, di });
    }
  }

  // Save workout content for each slot (workoutId follows the content)
  const contents = tail.map(({ wi, di }) => {
    const d = updated[wi].days[di];
    return { label: d.label, isRest: d.isRest, exercises: d.exercises, workoutId: d.workoutId };
  });

  // Determine which tail indices fall within the time-off range
  const timeOffIndices = new Set();
  tail.forEach(({ wi, di }, idx) => {
    const d = new Date(updated[wi].days[di].date); d.setHours(0, 0, 0, 0);
    if (d >= from && d <= to) timeOffIndices.add(idx);
  });

  // Mark all time-off days as rest
  for (const idx of timeOffIndices) {
    const { wi, di } = tail[idx];
    const slot = updated[wi].days[di];
    updated[wi].days[di] = {
      dayNum: slot.dayNum,
      workoutId: null,
      date: slot.date,
      label: "Rest (Time Off)",
      isRest: true,
      exercises: [],
      timeOff: true,
    };
  }

  // Collect non-time-off workout content (preserving order)
  const nonTimeOffContent = contents.filter((_, idx) => !timeOffIndices.has(idx));

  // Place non-time-off content into non-time-off slots after the time-off range
  const availableSlots = tail.filter((_, idx) => !timeOffIndices.has(idx));
  for (let i = 0; i < availableSlots.length; i++) {
    const { wi, di } = availableSlots[i];
    const slot = updated[wi].days[di];
    if (i < nonTimeOffContent.length) {
      const content = nonTimeOffContent[i];
      updated[wi].days[di] = {
        dayNum: slot.dayNum,
        date: slot.date,
        workoutId: content.workoutId,
        label: content.label,
        isRest: content.isRest,
        exercises: content.exercises,
        ...(i > 0 || contents[0].isRest ? {} : { shiftedFrom: { originalDate: "time-off" } }),
      };
    } else {
      // Extra slots at the end become rest (workouts dropped)
      updated[wi].days[di] = {
        dayNum: slot.dayNum,
        date: slot.date,
        workoutId: null,
        label: "Rest",
        isRest: true,
        exercises: [],
      };
    }
  }

  return updated;
}

/* ── Apply all stored time-off ranges to month data ──────────── */

export function applyAllTimeOff(monthData, timeOffRanges) {
  if (!timeOffRanges || timeOffRanges.length === 0) return monthData;
  let result = monthData;
  // Sort ranges chronologically so shifts compose correctly
  const sorted = [...timeOffRanges].sort((a, b) => new Date(a.from) - new Date(b.from));
  for (const range of sorted) {
    result = applyTimeOff(result, range.from, range.to);
  }
  return result;
}

/** Returns a Map of supersetGroup → [exerciseIndex, ...] for a day's exercises. */
export function getSupersetGroups(exercises) {
  const groups = new Map();
  exercises.forEach((entry, idx) => {
    const sg = entry.supersetGroup ?? entry.supersetGroup;
    if (sg != null) {
      if (!groups.has(sg)) groups.set(sg, []);
      groups.get(sg).push(idx);
    }
  });
  return groups;
}

export function calcBuilderWeeklyVol(weekTemplate) {
  const vol = {};
  weekTemplate.forEach(day => {
    if (day.isRest || !day.exercises.length) return;
    day.exercises.forEach(entry => {
      const exId = typeof entry === "string" ? entry : entry.id;
      const sets = entry.setDetails ? entry.setDetails.length : 3;
      const ex = EXERCISES[exId]; if (!ex) return;
      ex.muscles.forEach(m => { vol[m.name] = (vol[m.name] || 0) + sets * m.contribution; });
    });
  });
  return vol;
}
