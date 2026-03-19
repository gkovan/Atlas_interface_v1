import { useState, useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useTheme } from "../context/theme.js";
import { useIsMobile } from "../hooks/useIsMobile.js";
import {
  weekMuscleVol,
  getWeekSets,
  DAY_NAMES,
  MO_NAMES,
} from "../utils/helpers.js";
import { loadProfile, loadWorkoutLogs, loadDismissedShifts, saveDismissedShifts, pruneDismissedShifts } from "../utils/storage.js";
import { getPersonalizedConfig } from "../utils/personalization-engine.js";
import {
  getOverviewStats,
  getWeeklyVolumeTrend,
  getExerciseHistory,
  detectPRs,
  detectMissedWorkouts,
} from "../utils/progress-engine.js";
import { shiftMissedWorkout } from "../utils/plan-engine.js";
import { generateReport } from "../utils/intelligence-engine.js";
import { generateInsights, CATEGORY } from "../utils/insights-engine.js";
import { EXERCISES } from "../data/exercise-data.js";
import {
  StatCard,
  GoalRing,
  BarChart,
  PatternBadge,
  MuscleDiagram,
  cardStyle,
} from "./shared.jsx";

export default function DashboardHome({ plan, monthData, onMonthDataChange, onStartBuilder }) {
  const t = useTheme();
  const navigate = useNavigate();
  const isMobile = useIsMobile();

  // Show empty state CTA when no plan exists
  if (!plan?.planId || !plan?.splitKey) {
    return (
      <div style={{ maxWidth: 600, margin: "80px auto", textAlign: "center", padding: "0 24px" }}>
        <div style={{ fontSize: 48, marginBottom: 16 }}>{"\uD83C\uDFCB\uFE0F"}</div>
        <h2 style={{ fontSize: 24, fontWeight: 800, color: t.text, marginBottom: 8 }}>Ready to start training?</h2>
        <p style={{ fontSize: 14, color: t.textMuted, lineHeight: 1.6, marginBottom: 32 }}>
          Create your first plan to start tracking workouts, analyzing volume, and making progress.
        </p>
        <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
          <button
            onClick={() => onStartBuilder && onStartBuilder()}
            style={{
              padding: "14px 32px", borderRadius: 12, fontSize: 14, fontWeight: 700,
              cursor: "pointer", border: "none",
              background: t.colors.primary, color: "#FFFFFF",
            }}
          >
            Build Your Plan
          </button>
          <button
            onClick={() => navigate("/profile")}
            style={{
              padding: "14px 24px", borderRadius: 12, fontSize: 14, fontWeight: 600,
              cursor: "pointer",
              background: "transparent", border: `1px solid ${t.border}`, color: t.textMuted,
            }}
          >
            Edit Profile
          </button>
        </div>
      </div>
    );
  }

  const profile = useMemo(() => loadProfile(), []);
  const config = useMemo(() => getPersonalizedConfig(profile), [profile]);
  // Read logs fresh each render — localStorage reads are fast, and stale logs
  // cause missed-workout indicators to stick after completing a workout
  const logs = loadWorkoutLogs();

  // Missed workout detection
  const [dismissedIds, setDismissedIds] = useState(() => loadDismissedShifts());

  // Prune stale dismissed shift IDs on mount
  useEffect(() => {
    const pruned = pruneDismissedShifts(plan.planId, monthData);
    if (pruned) setDismissedIds(pruned);
  }, []);
  const missedWorkouts = useMemo(
    () => detectMissedWorkouts(logs, monthData, plan.planId),
    [logs, monthData, plan.planId],
  );
  const pendingShifts = missedWorkouts.filter(
    m => !dismissedIds.includes(`${plan.planId}:${m.dayNum}`),
  );

  const [shiftError, setShiftError] = useState(null);

  const handleAcceptShift = (missed) => {
    if (!onMonthDataChange) return;
    const { monthData: updated, shiftedCount } = shiftMissedWorkout(monthData, missed.weekIdx, missed.dayIdx);
    if (shiftedCount > 0) {
      onMonthDataChange(updated);
    } else {
      setShiftError("Couldn't shift: no days remaining after this one");
      setTimeout(() => setShiftError(null), 3000);
    }
    // Mark as handled
    const id = `${plan.planId}:${missed.dayNum}`;
    const next = [...dismissedIds, id];
    setDismissedIds(next);
    saveDismissedShifts(next);
  };

  const handleDismissShift = (missed) => {
    const id = `${plan.planId}:${missed.dayNum}`;
    const next = [...dismissedIds, id];
    setDismissedIds(next);
    saveDismissedShifts(next);
  };

  const stats = useMemo(
    () => getOverviewStats(logs, monthData, plan.planId),
    [logs, monthData, plan.planId],
  );

  const weeklyTrend = useMemo(
    () => getWeeklyVolumeTrend(logs, monthData, plan.planId),
    [logs, monthData, plan.planId],
  );

  const prs = useMemo(() => {
    const exHist = getExerciseHistory(logs, monthData, plan.planId);
    return detectPRs(exHist);
  }, [logs, monthData, plan.planId]);

  const { insights, readiness } = useMemo(() => {
    const report = generateReport({
      weekTemplate: plan.weekTemplate,
      logs,
      monthData,
      planId: plan.planId,
    });
    return { insights: generateInsights(report), readiness: report.readiness };
  }, [plan, logs, monthData]);

  // Find today's workout (or rest day + next upcoming)
  const { todayDay, todayWeekIdx, todayDayIdx, nextDay, nextWeekIdx, nextDayIdx, isRestDay } =
    useMemo(() => {
      const now = new Date();
      now.setHours(0, 0, 0, 0);
      const nowTime = now.getTime();
      let tDay = null, tWi = null, tDi = null;
      let nDay = null, nWi = null, nDi = null;

      for (let wi = 0; wi < monthData.length; wi++) {
        for (let di = 0; di < monthData[wi].days.length; di++) {
          const day = monthData[wi].days[di];
          const d = new Date(day.date);
          d.setHours(0, 0, 0, 0);
          if (d.getTime() === nowTime) {
            tDay = day; tWi = wi; tDi = di;
          }
          if (d.getTime() >= nowTime && !day.isRest && !nDay) {
            // Skip today if it's already found as tDay (we want next if today is rest)
            if (d.getTime() === nowTime && tDay && !tDay.isRest) continue;
            if (d.getTime() > nowTime || (tDay && tDay.isRest)) {
              nDay = day; nWi = wi; nDi = di;
            }
          }
        }
      }

      // If today is a training day, it IS the "next" workout
      if (tDay && !tDay.isRest) {
        return { todayDay: tDay, todayWeekIdx: tWi, todayDayIdx: tDi, nextDay: tDay, nextWeekIdx: tWi, nextDayIdx: tDi, isRestDay: false };
      }
      return { todayDay: tDay, todayWeekIdx: tWi, todayDayIdx: tDi, nextDay: nDay, nextWeekIdx: nWi, nextDayIdx: nDi, isRestDay: !!tDay };
    }, [monthData]);

  // Top 5 PRs, sorted by most recent
  const topPRs = useMemo(() => {
    const prList = [];
    Object.entries(prs).forEach(([exId, prData]) => {
      const ex = EXERCISES[exId];
      const name = ex ? ex.name : exId;
      if (prData.weight?.value) {
        prList.push({ name, type: "Weight", value: `${prData.weight.value} lbs`, date: prData.weight.date });
      }
      if (prData.est1RM?.value) {
        prList.push({ name, type: "Est 1RM", value: `${prData.est1RM.value} lbs`, date: prData.est1RM.date });
      }
    });
    prList.sort((a, b) => new Date(b.date) - new Date(a.date));
    return prList.slice(0, 5);
  }, [prs]);

  // Weekly trend bar chart data
  const trendChartData = useMemo(() => {
    return weeklyTrend.map((w) => ({
      value: w.totalVolume || w.totalSets || 0,
      label: w.label || `W${w.weekNum + 1}`,
    }));
  }, [weeklyTrend]);

  // Average weekly muscle volume for diagram
  const avgWeekMusc = useMemo(() => {
    const allMusc = {};
    monthData.forEach((w) => {
      const mv = weekMuscleVol(w);
      Object.entries(mv).forEach(([m, s]) => { allMusc[m] = (allMusc[m] || 0) + s; });
    });
    const avg = {};
    Object.entries(allMusc).forEach(([m, s]) => { avg[m] = s / monthData.length; });
    return avg;
  }, [monthData]);

  const INSIGHT_STYLES = {
    celebration: { color: "#22C55E", bg: "rgba(34,197,94,0.07)" },
    warning: { color: "#F59E0B", bg: "rgba(245,158,11,0.07)" },
    suggestion: { color: "#3B82F6", bg: "rgba(59,130,246,0.07)" },
    info: { color: "#94A3B8", bg: "rgba(148,163,184,0.07)" },
  };

  return (
    <div style={{ maxWidth: 900, margin: "0 auto" }}>
      {/* Missed workout shift suggestions */}
      {pendingShifts.length > 0 && (
        <div style={{ marginBottom: 16, display: "flex", flexDirection: "column", gap: 8 }}>
          {pendingShifts.slice(0, 3).map((missed) => {
            const d = new Date(missed.date);
            const dateStr = `${DAY_NAMES[d.getDay()]}, ${MO_NAMES[d.getMonth()]} ${d.getDate()}`;
            return (
              <div key={missed.dayNum} style={{
                ...cardStyle(t, { padding: 16 }),
                borderLeft: "3px solid #F59E0B",
              }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 600, color: t.text }}>
                      Missed: {missed.label}
                    </div>
                    <div style={{ fontSize: 11, color: t.textDim, marginTop: 2 }}>
                      {dateStr} - Shift remaining workouts forward?
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                    <button onClick={() => handleDismissShift(missed)} style={{
                      padding: "6px 12px", borderRadius: 6,
                      border: `1px solid ${t.border}`, background: "transparent",
                      color: t.textMuted, fontSize: 11, fontWeight: 600, cursor: "pointer",
                    }}>Dismiss</button>
                    <button onClick={() => handleAcceptShift(missed)} style={{
                      padding: "6px 12px", borderRadius: 6,
                      border: "none", background: "#F59E0B", color: "#000",
                      fontSize: 11, fontWeight: 700, cursor: "pointer",
                    }}>Shift Plan</button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {shiftError && (
        <div style={{ marginBottom: 12, padding: "10px 16px", borderRadius: 8, background: "rgba(239,68,68,0.08)", color: "#EF4444", fontSize: 12, fontWeight: 600 }}>
          {shiftError}
        </div>
      )}

      {/* Today's Workout */}
      {isRestDay ? (
        <div style={{ marginBottom: 24 }}>
          <div style={{
            ...cardStyle(t, { padding: 32 }),
            textAlign: "center",
            marginBottom: 12,
          }}>
            <div style={{ fontSize: 40, marginBottom: 8 }}>😴</div>
            <div style={{ fontSize: 20, fontWeight: 700, color: t.text }}>Rest Day</div>
            <div style={{ fontSize: 14, color: t.textDim, marginTop: 6 }}>
              Recovery is part of the plan.
            </div>
          </div>
          {nextDay && (
            <div
              style={{
                ...cardStyle(t, { padding: 20 }),
                cursor: "pointer",
              }}
              onClick={() => navigate(`/plan/week/${nextWeekIdx}/day/${nextDayIdx}`)}
            >
              <div style={{ fontSize: 11, color: t.textMuted, fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 8 }}>
                Coming Up
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <div style={{ fontSize: 16, fontWeight: 600, color: t.text }}>{nextDay.label}</div>
                  <div style={{ fontSize: 12, color: t.textDim, marginTop: 4 }}>
                    {nextDay.exercises?.length || 0} exercises · {nextDay.exercises?.reduce((s, e) => s + e.sets.length, 0) || 0} sets
                  </div>
                </div>
                <span style={{ fontSize: 13, color: t.textDim }}>→</span>
              </div>
            </div>
          )}
        </div>
      ) : nextDay ? (
        <div
          style={{
            ...cardStyle(t, { padding: 24, marginBottom: 24 }),
            cursor: "pointer",
          }}
          onClick={() => navigate(`/plan/week/${nextWeekIdx}/day/${nextDayIdx}`)}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 16 }}>
            <div>
              <div style={{ fontSize: 11, color: t.textMuted, fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4 }}>
                Today's Workout
              </div>
              <div style={{ fontSize: 20, fontWeight: 700, color: t.text }}>{nextDay.label}</div>
            </div>
            <button
              style={{
                padding: "8px 20px",
                borderRadius: 8,
                border: "none",
                background: t.text,
                color: t.bg,
                fontSize: 13,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Start Workout
            </button>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {nextDay.exercises?.slice(0, 6).map((ex, i) => {
              const exData = EXERCISES[ex.exercise_id];
              return (
                <span key={i} style={{
                  fontSize: 12,
                  padding: "4px 10px",
                  borderRadius: 6,
                  background: t.surface2,
                  color: t.textMuted,
                  fontWeight: 500,
                  border: `1px solid ${t.border}`,
                }}>
                  {exData?.name || ex.exercise_id}
                </span>
              );
            })}
            {nextDay.exercises?.length > 6 && (
              <span style={{ fontSize: 12, color: t.textFaint, alignSelf: "center" }}>
                +{nextDay.exercises.length - 6} more
              </span>
            )}
          </div>
        </div>
      ) : (
        <div style={{ ...cardStyle(t, { padding: 24, marginBottom: 24 }), textAlign: "center" }}>
          <div style={{ fontSize: 14, color: t.textDim }}>No upcoming workouts in this training block.</div>
        </div>
      )}

      {/* Stats Row */}
      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "repeat(2, 1fr)" : "repeat(4, 1fr)", gap: 12, marginBottom: 24 }}>
        <StatCard label="Streak" value={`${stats.streak} wk${stats.streak !== 1 ? "s" : ""}`} color={stats.streak >= 3 ? "#22C55E" : undefined} />
        <StatCard label="Completion" value={`${stats.avgCompletion}%`} color={stats.avgCompletion >= 80 ? "#22C55E" : stats.avgCompletion >= 50 ? "#F59E0B" : "#EF4444"} />
        <StatCard label="Workouts" value={stats.totalWorkouts} color="#3B82F6" />
        <div style={{ ...cardStyle(t, { padding: 20 }), display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
          <GoalRing pct={readiness.overall} size={56} strokeWidth={4} label="Readiness" readinessBreakdown={readiness.components} />
        </div>
      </div>

      {/* Two-column grid */}
      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr", gap: 16, marginBottom: 24 }}>
        {/* Weekly Volume Trend */}
        <div style={cardStyle(t, { padding: 20 })}>
          <div style={{ fontSize: 11, color: t.textMuted, fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 12 }}>
            Weekly Volume
          </div>
          {trendChartData.length > 0 ? (
            <BarChart data={trendChartData} width={isMobile ? 280 : 360} height={120} barColor="#3B82F6" />
          ) : (
            <div style={{ fontSize: 12, color: t.textFaint, textAlign: "center", padding: 20 }}>
              Log workouts to see trends
            </div>
          )}
        </div>

        {/* Recent PRs */}
        <div style={cardStyle(t, { padding: 20 })}>
          <div style={{ fontSize: 11, color: t.textMuted, fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 12 }}>
            Recent PRs
          </div>
          {topPRs.length > 0 ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {topPRs.map((pr, i) => (
                <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <span style={{ fontSize: 12, fontWeight: 600, color: t.text }}>{pr.name}</span>
                    <span style={{ fontSize: 11, color: t.textFaint, marginLeft: 6 }}>{pr.type}</span>
                  </div>
                  <span style={{ fontSize: 13, fontWeight: 600, color: "#22C55E" }}>{pr.value}</span>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ fontSize: 12, color: t.textFaint, textAlign: "center", padding: 20 }}>
              PRs will appear as you log workouts
            </div>
          )}
        </div>

        {/* Insights */}
        <div style={cardStyle(t, { padding: 20 })}>
          <div style={{ fontSize: 11, color: t.textMuted, fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 12 }}>
            Insights
          </div>
          {insights.length > 0 ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {insights.slice(0, 4).map((insight) => {
                const s = INSIGHT_STYLES[insight.category] || INSIGHT_STYLES.info;
                return (
                  <div key={insight.id} style={{
                    display: "flex", alignItems: "flex-start", gap: 8,
                    padding: "8px 10px", borderRadius: 8, background: s.bg,
                  }}>
                    <div style={{ width: 5, height: 5, borderRadius: "50%", background: s.color, marginTop: 5, flexShrink: 0 }} />
                    <div>
                      <div style={{ fontSize: 11, fontWeight: 600, color: s.color, lineHeight: 1.3 }}>{insight.title}</div>
                      <div style={{ fontSize: 10, color: t.textDim, lineHeight: 1.4, marginTop: 2 }}>{insight.message}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div style={{ fontSize: 12, color: t.textFaint, textAlign: "center", padding: 20 }}>
              Insights will appear as you train
            </div>
          )}
        </div>

        {/* Muscle Diagram */}
        <div style={{ ...cardStyle(t, { padding: 20 }), display: "flex", flexDirection: "column", alignItems: "center" }}>
          <div style={{ fontSize: 11, color: t.textMuted, fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 12, alignSelf: "flex-start" }}>
            Muscle Coverage
          </div>
          <MuscleDiagram muscleVol={avgWeekMusc} size={120} config={config} />
        </div>
      </div>
    </div>
  );
}
