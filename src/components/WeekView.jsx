import { useMemo } from "react";
import { useTheme, themes } from "../context/theme.js";
import { EXERCISES } from "../data/exercise-data.js";
import { DAY_NAMES, MO_NAMES, PATTERN_COLORS, MUSCLE_COLORS, getDayPattern, getDaySets, getWeekSets, weekMuscleVol, calcPersonalizedGoalPcts, personalizedOverallGoalPct, goalPctColor } from "../utils/helpers.js";
import { loadProfile, loadWorkoutLogs } from "../utils/storage.js";
import { getPersonalizedConfig } from "../utils/personalization-engine.js";
import { useIsMobile } from "../hooks/useIsMobile.js";
import { PatternBadge, cardStyle } from "./shared.jsx";

const REST_DAY_TIPS = [
  "Focus on sleep quality tonight",
  "Light stretching or yoga helps recovery",
  "Stay hydrated \u2014 aim for 3L today",
  "Foam roll any tight spots",
  "Nutrition matters \u2014 prioritize protein",
  "Active recovery: a light walk helps",
  "Mental rest is recovery too",
];

export default function WeekView({ week, onDay, onBack, onPrevWeek, onNextWeek }) {
  const t = useTheme();
  const isMobile = useIsMobile();
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const profile = useMemo(() => loadProfile(), []);
  const config = useMemo(() => getPersonalizedConfig(profile), [profile]);
  const logs = useMemo(() => loadWorkoutLogs(), []);
  const dayHasLogs = (day) => {
    if (day.workoutId) return !!logs[day.workoutId];
    return Object.keys(logs).some(k => k.endsWith(`:${day.dayNum}`));
  };

  const mv = weekMuscleVol(week);
  const goalPcts = calcPersonalizedGoalPcts(mv, config);
  const overall = personalizedOverallGoalPct(goalPcts, config);

  const trainingDays = week.days.filter((d) => !d.isRest);

  return (
    <div>
      {/* Back button */}
      <button 
        onClick={onBack} 
        style={{ 
          fontSize: 13, 
          color: t.textMuted, 
          background: "none", 
          border: "none", 
          cursor: "pointer", 
          marginBottom: 20, 
          display: "flex", 
          alignItems: "center", 
          gap: 8,
          padding: "8px 0",
          fontWeight: 500,
        }}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
          <path d="M10 12L6 8L10 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
        Back to Month
      </button>

      {/* Week header */}
      <div style={{ marginBottom: isMobile ? 20 : 32 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 8 }}>
          {onPrevWeek && (
            <button onClick={onPrevWeek} style={{
              width: 32, height: 32, borderRadius: 8, border: `1px solid ${t.border}`,
              background: t.surface, cursor: "pointer", display: "flex", alignItems: "center",
              justifyContent: "center", color: t.textMuted, flexShrink: 0,
            }}>
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                <path d="M10 12L6 8L10 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </button>
          )}
          <h2 style={{
            fontSize: isMobile ? 22 : 28,
            fontWeight: 600,
            color: t.text,
            letterSpacing: -0.5,
            margin: 0,
          }}>
            {week.label}
          </h2>
          {onNextWeek && (
            <button onClick={onNextWeek} style={{
              width: 32, height: 32, borderRadius: 8, border: `1px solid ${t.border}`,
              background: t.surface, cursor: "pointer", display: "flex", alignItems: "center",
              justifyContent: "center", color: t.textMuted, flexShrink: 0,
            }}>
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                <path d="M6 4L10 8L6 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </button>
          )}
        </div>
        <div style={{
          display: "flex",
          gap: isMobile ? 8 : 16,
          fontSize: isMobile ? 12 : 14,
          color: t.textDim,
          alignItems: "center",
          flexWrap: "wrap",
        }}>
          <span style={{ fontWeight: 500 }}>{getWeekSets(week)} total sets</span>
          <span style={{ color: t.border }}>|</span>
          <span>{trainingDays.length} training days</span>
          <span style={{ color: t.border }}>|</span>
          <span style={{ 
            color: overall >= 80 ? t.colors.success : t.textDim, 
            fontWeight: 600,
          }}>
            {overall}% of goal
          </span>
        </div>
      </div>

      {/* 7-day grid (desktop) / vertical list (mobile) */}
      <div style={{
        display: isMobile ? "flex" : "grid",
        flexDirection: isMobile ? "column" : undefined,
        gridTemplateColumns: isMobile ? undefined : "repeat(7, 1fr)",
        gap: isMobile ? 8 : 10,
        marginBottom: isMobile ? 24 : 36,
      }}>
        {week.days.map((day, di) => {
          const pat = getDayPattern(day);
          const isRest = day.isRest;
          const dayDate = new Date(day.date);
          dayDate.setHours(0, 0, 0, 0);
          const isPast = dayDate < today;
          const isToday = dayDate.getTime() === today.getTime();
          const dimmed = isRest || isPast;

          return (
            <button
              key={di}
              onClick={() => !isRest && onDay(di)}
              style={isMobile ? {
                display: "flex",
                alignItems: "center",
                gap: 12,
                padding: "14px 14px",
                background: isToday ? (t.surface3 || t.surface2) : t.surface,
                border: isToday ? `2px solid ${t.colors?.primary || "#6366F1"}` : `1px solid ${t.border}`,
                borderRadius: 10,
                cursor: isRest ? "default" : "pointer",
                opacity: dimmed && !isToday ? 0.5 : 1,
                textAlign: "left",
                width: "100%",
                transition: "all 0.15s ease",
              } : {
                background: isToday ? (t.surface3 || t.surface2) : dimmed ? t.surface2 : t.surface,
                border: isToday ? `2px solid ${t.colors?.primary || "#6366F1"}` : `1px solid ${t.border}`,
                borderRadius: 12,
                padding: 16,
                cursor: isRest ? "default" : "pointer",
                textAlign: "left",
                opacity: dimmed && !isToday ? 0.5 : 1,
                minHeight: 140,
                transition: "all 0.15s ease",
                boxShadow: isToday ? `0 0 0 1px ${t.colors?.primary || "#6366F1"}22` : dimmed ? "none" : t.shadow,
                display: "flex",
                flexDirection: "column",
              }}
              onMouseEnter={(e) => {
                if (!isRest && !isMobile) {
                  e.currentTarget.style.transform = "translateY(-2px)";
                  e.currentTarget.style.boxShadow = t.shadowLg;
                }
              }}
              onMouseLeave={(e) => {
                if (!isRest && !isMobile) {
                  e.currentTarget.style.transform = "translateY(0)";
                  e.currentTarget.style.boxShadow = isToday ? `0 0 0 1px ${t.colors?.primary || "#6366F1"}22` : dimmed ? "none" : t.shadow;
                }
              }}
            >
              {isMobile ? (
                /* Mobile: horizontal card */
                <>
                  <span style={{ fontSize: 11, fontWeight: 600, color: t.textDim, width: 32, flexShrink: 0, textAlign: "center" }}>
                    {DAY_NAMES[day.date.getDay()]?.slice(0, 3)}
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ fontSize: 14, fontWeight: isRest ? 400 : 600, color: isRest ? t.textFaint : t.text }}>{day.label}</span>
                    {!isRest && <span style={{ fontSize: 11, color: t.textMuted, marginLeft: 8 }}>{day.exercises.length} ex</span>}
                  </div>
                  <div style={{ display: "flex", gap: 4, alignItems: "center", flexShrink: 0 }}>
                    {!isRest && pat && <span style={{ fontSize: 10, padding: "2px 6px", borderRadius: 4, background: t.surface2, color: t.textDim, fontWeight: 500 }}>{pat}</span>}
                    {isToday && !isRest && dayHasLogs(day) && <span style={{ fontSize: 9, padding: "2px 6px", borderRadius: 4, background: "rgba(34,197,94,0.12)", color: "#22C55E", fontWeight: 600 }}>Done</span>}
                    {isToday && !isRest && !dayHasLogs(day) && <span style={{ fontSize: 9, padding: "3px 8px", borderRadius: 4, background: t.ctaBg, color: t.ctaText, fontWeight: 600 }}>Start</span>}
                  </div>
                </>
              ) : (
                /* Desktop: vertical card */
                <>
                  <span style={{ fontSize: 11, color: t.textDim, marginBottom: 6, fontWeight: 500 }}>{DAY_NAMES[day.date.getDay()]}</span>
                  <span style={{ fontSize: 10, color: t.textFaint, marginBottom: 8 }}>{MO_NAMES[day.date.getMonth()]} {day.date.getDate()}</span>
                  <span style={{ fontSize: 15, fontWeight: 600, color: isRest ? t.textFaint : t.text, marginBottom: 8 }}>{day.label}</span>
                  {!isRest && pat && <span style={{ fontSize: 10, padding: "3px 8px", borderRadius: 4, background: t.surface2, color: t.textMuted, fontWeight: 500, alignSelf: "flex-start", marginBottom: 8 }}>{pat}</span>}
                  {isRest && <span style={{ marginTop: "auto", fontSize: 10, color: t.textFaint, fontWeight: 400, fontStyle: "italic", lineHeight: 1.3 }}>{REST_DAY_TIPS[di % REST_DAY_TIPS.length]}</span>}
                  {!isRest && <span style={{ marginTop: "auto", fontSize: 12, color: t.textMuted, fontWeight: 500 }}>{day.exercises.length} exercises</span>}
                  {isToday && !isRest && (
                    dayHasLogs(day) ? (
                      <span style={{ fontSize: 10, padding: "4px 10px", borderRadius: 6, background: "rgba(34,197,94,0.12)", color: "#22C55E", fontWeight: 600, marginTop: 8, alignSelf: "flex-start", display: "flex", alignItems: "center", gap: 4 }}>
                        <svg width="11" height="11" viewBox="0 0 12 12" fill="none"><path d="M2.5 6L5 8.5L9.5 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
                        Completed
                      </span>
                    ) : (
                      <span style={{ fontSize: 10, padding: "4px 10px", borderRadius: 6, background: t.ctaBg, color: t.ctaText, fontWeight: 600, marginTop: 8, alignSelf: "flex-start" }}>Start Workout</span>
                    )
                  )}
                </>
              )}
            </button>
          );
        })}
      </div>

      {/* Exercise breakdown */}
      <div style={{ 
        background: t.surface,
        borderRadius: 16,
        border: `1px solid ${t.border}`,
        boxShadow: t.shadow,
        overflow: "hidden",
      }}>
        <div style={{ 
          padding: "16px 20px",
          borderBottom: `1px solid ${t.border}`,
          background: t.surface2,
        }}>
          <h3 style={{ 
            fontSize: 14, 
            fontWeight: 600, 
            color: t.text,
            margin: 0,
          }}>
            Exercise Breakdown
          </h3>
        </div>

        <div style={{ padding: 20 }}>
          {trainingDays.map((day, di) => {
            const pat = getDayPattern(day);
            return (
              <div key={di} style={{ marginBottom: di < trainingDays.length - 1 ? 24 : 0 }}>
                {/* Day header */}
                <div style={{ 
                  display: "flex", 
                  alignItems: "center", 
                  justifyContent: "space-between",
                  marginBottom: 12,
                  paddingBottom: 8,
                  borderBottom: `1px solid ${t.border}`,
                }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span style={{ fontSize: 14, fontWeight: 600, color: t.text }}>{day.label}</span>
                    {pat && (
                      <span style={{
                        fontSize: 10,
                        padding: "2px 8px",
                        borderRadius: 4,
                        background: t.surface2,
                        color: t.textMuted,
                        fontWeight: 500,
                      }}>
                        {pat}
                      </span>
                    )}
                  </div>
                  <span style={{ fontSize: 12, color: t.textDim, fontWeight: 500 }}>
                    {getDaySets(day)} sets
                  </span>
                </div>

                {/* Exercise rows */}
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  {day.exercises.map((entry, ei) => {
                    const ex = EXERCISES[entry.exercise_id];
                    if (!ex) return null;
                    const directMuscles = ex.muscles.filter((m) => m.role === "direct");
                    return (
                      <div key={ei} style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        padding: "10px 12px",
                        borderRadius: 8,
                        background: ei % 2 === 0 ? t.surface2 : "transparent",
                      }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                          <span style={{ 
                            fontSize: 13, 
                            fontWeight: 500, 
                            color: t.text, 
                            whiteSpace: "nowrap", 
                            overflow: "hidden", 
                            textOverflow: "ellipsis",
                          }}>
                            {ex.name}
                          </span>
                          <div style={{ display: "flex", gap: 4, flexWrap: "nowrap", overflow: "hidden" }}>
                            {directMuscles.slice(0, 2).map((m) => (
                              <span key={m.name} style={{
                                fontSize: 10,
                                padding: "2px 6px",
                                borderRadius: 4,
                                background: t.surface3,
                                color: t.textMuted,
                                whiteSpace: "nowrap",
                                fontWeight: 500,
                              }}>
                                {m.name}
                              </span>
                            ))}
                          </div>
                        </div>
                        <span style={{ 
                          fontSize: 12, 
                          color: t.textDim, 
                          flexShrink: 0, 
                          marginLeft: 12,
                          fontWeight: 500,
                        }}>
                          {entry.sets.length} sets
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {trainingDays.length === 0 && (
            <div style={{ 
              fontSize: 13, 
              color: t.textFaint, 
              textAlign: "center", 
              padding: "32px 0",
            }}>
              No training days this week
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
