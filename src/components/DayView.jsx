import { useState, useEffect, useRef, useMemo } from "react";
import { useTheme } from "../context/theme.js";
import { EXERCISES } from "../data/exercise-data.js";
import { PATTERN_COLORS, MUSCLE_COLORS, getDayPattern, getDaySets, getDayVol, DAY_NAMES, MO_NAMES } from "../utils/helpers.js";
import { loadWorkoutLogs, saveWorkoutLogs, loadSessionMeta, saveSessionMeta, loadProfile } from "../utils/storage.js";
import { getPersonalizedConfig } from "../utils/personalization-engine.js";
import { getSupersetGroups } from "../utils/plan-engine.js";
import { useIsMobile } from "../hooks/useIsMobile.js";
import { PatternBadge, cardStyle } from "./shared.jsx";
import GymMode from "./GymMode.jsx";
import WorkoutComplete from "./WorkoutComplete.jsx";

function SetPill({ set, idx, logged, accentColor }) {
  const t = useTheme();
  const isL = logged != null;
  const hit = isL && logged.reps >= set.r;
  const up = isL && logged.w > set.w;

  let borderColor = t.border;
  let bgColor = t.surface2;
  let textColor = t.textMuted;
  let statusIcon = null;
  
  if (isL && hit && !up) { 
    borderColor = t.colors.success; 
    bgColor = `${t.colors.success}10`; 
    textColor = t.colors.success;
    statusIcon = (
      <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
        <path d="M2.5 6L5 8.5L9.5 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    );
  }
  else if (isL && up) { 
    borderColor = t.colors.warning; 
    bgColor = `${t.colors.warning}10`; 
    textColor = t.colors.warning;
    statusIcon = (
      <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
        <path d="M6 9V3M6 3L3 6M6 3L9 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    );
  }
  else if (isL && !hit) { 
    borderColor = t.colors.error; 
    bgColor = `${t.colors.error}10`; 
    textColor = t.colors.error;
    statusIcon = (
      <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
        <path d="M3 3L9 9M9 3L3 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    );
  }

  // Apply accent color for unlogged superset pills
  if (!isL && accentColor) {
    borderColor = `${accentColor}40`;
    bgColor = `${accentColor}10`;
    textColor = accentColor;
  }

  const dw = isL ? logged.w : set.w;
  const dr = isL ? logged.reps : set.r;

  return (
    <div style={{
      border: `1px solid ${borderColor}`, 
      background: bgColor, 
      color: textColor, 
      borderRadius: 8,
      padding: "10px 14px", 
      fontSize: 13,
      minWidth: 80, 
      textAlign: "center",
      transition: "all 0.15s ease",
    }}>
      <div style={{ 
        fontSize: 10, 
        opacity: 0.7, 
        marginBottom: 4,
        fontWeight: 500,
        textTransform: "uppercase",
        letterSpacing: "0.05em",
      }}>
        Set {idx + 1}
      </div>
      <div style={{ 
        display: "flex", 
        alignItems: "center", 
        justifyContent: "center", 
        gap: 6,
        fontWeight: 600,
      }}>
        {dw > 0 ? `${dw} x ${dr}` : `BW x ${dr}`}
        {statusIcon}
      </div>
    </div>
  );
}

export default function DayView({ day, planId, onBack, onPrevDay, onNextDay }) {
  const t = useTheme();
  const isMobile = useIsMobile();
  // Use stable workoutId as the log key (survives shifts/reordering)
  const dayKey = day.workoutId || `${planId || "legacy"}:${day.dayNum}`;

  const [sessionActive, setSessionActive] = useState(false);
  const [showCelebration, setShowCelebration] = useState(false);
  const [sessionMeta, setSessionMeta] = useState(() => loadSessionMeta(dayKey));
  const [staleSession, setStaleSession] = useState(null);
  // Keep a ref so endSession always reads the latest startTime (avoids stale closures)
  const sessionMetaRef = useRef(sessionMeta);
  const [logged, setLogged] = useState(() => {
    const all = loadWorkoutLogs();
    return all[dayKey] || {};
  });

  // Track dayKey changes to distinguish "load from nav" vs "save from user input"
  const prevDayKeyRef = useRef(dayKey);
  const skipSaveRef = useRef(true); // skip the initial mount save

  // Load logs when navigating to a different day
  useEffect(() => {
    if (prevDayKeyRef.current !== dayKey) {
      prevDayKeyRef.current = dayKey;
      skipSaveRef.current = true;
      const all = loadWorkoutLogs();
      setLogged(all[dayKey] || {});
      const newMeta = loadSessionMeta(dayKey);
      setSessionMeta(newMeta);
      sessionMetaRef.current = newMeta;
      setSessionActive(false);
      setStaleSession(null);
    }
  }, [dayKey]);

  // Detect zombie sessions (started 4+ hours ago, never ended)
  const STALE_THRESHOLD_MS = 4 * 60 * 60 * 1000;
  useEffect(() => {
    const meta = loadSessionMeta(dayKey);
    if (meta?.startTime) {
      const age = Date.now() - new Date(meta.startTime).getTime();
      setStaleSession(age > STALE_THRESHOLD_MS ? meta : null);
    } else {
      setStaleSession(null);
    }
  }, [dayKey]);

  // Persist whenever logged changes (but skip when change came from navigation load)
  useEffect(() => {
    if (skipSaveRef.current) {
      skipSaveRef.current = false;
      return;
    }
    const all = loadWorkoutLogs();
    if (Object.keys(logged).length > 0) {
      all[dayKey] = logged;
    } else {
      delete all[dayKey];
    }
    saveWorkoutLogs(all);
  }, [logged, dayKey]);

  // Warn user before closing tab during active session
  useEffect(() => {
    if (!sessionActive) return;
    const handler = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [sessionActive]);

  // Safety-net: flush session data when tab goes hidden
  useEffect(() => {
    if (!sessionActive) return;
    const handler = () => {
      if (document.visibilityState === "hidden") {
        saveSessionMeta(dayKey, sessionMetaRef.current);
        const all = loadWorkoutLogs();
        if (Object.keys(logged).length > 0) {
          all[dayKey] = logged;
        }
        saveWorkoutLogs(all);
      }
    };
    document.addEventListener("visibilitychange", handler);
    return () => document.removeEventListener("visibilitychange", handler);
  }, [sessionActive, dayKey, logged]);

  const profile = useMemo(() => loadProfile(), []);
  const config = useMemo(() => getPersonalizedConfig(profile), [profile]);

  const hasLogs = Object.keys(logged).length > 0;

  // Check if this day is today
  const todayDate = new Date();
  todayDate.setHours(0, 0, 0, 0);
  const dayDate = new Date(day.date);
  dayDate.setHours(0, 0, 0, 0);
  const isToday = dayDate.getTime() === todayDate.getTime();

  const pat = getDayPattern(day);
  const totalSets = getDaySets(day);
  const completedSets = Object.keys(logged).length;
  const pct = totalSets > 0 ? Math.round((completedSets / totalSets) * 100) : 0;
  let actualVol = 0;
  Object.values(logged).forEach((l) => { actualVol += l.w * l.reps; });

  const startSession = () => {
    // Preserve original startTime for resumed sessions
    const existing = loadSessionMeta(dayKey);
    const meta = existing || { startTime: new Date().toISOString() };
    saveSessionMeta(dayKey, meta);
    setSessionMeta(meta);
    sessionMetaRef.current = meta;
    setSessionActive(true);
  };

  const [sessionEnded, setSessionEnded] = useState(false);
  // Store final duration so it survives sessionMeta being cleared
  const [finalDuration, setFinalDuration] = useState(0);

  const endSession = () => {
    // Use ref to avoid stale closure — always reads the latest startTime
    const meta = sessionMetaRef.current;
    if (meta?.startTime) {
      setFinalDuration(Math.floor((new Date() - new Date(meta.startTime)) / 1000));
    }
    setSessionActive(false);
    setSessionEnded(true);
    // Clear session meta so it can't be "resumed" — session is final
    saveSessionMeta(dayKey, null);
    setSessionMeta(null);
    if (Object.keys(logged).length > 0) {
      setShowCelebration(true);
    }
  };

  const clearLogs = () => {
    setLogged({});
    setSessionActive(false);
    setSessionEnded(false);
    saveSessionMeta(dayKey, null);
    setSessionMeta(null);
  };

  // Called by GymMode when a set is logged
  const handleLog = (key, data) => {
    setLogged((prev) => ({ ...prev, [key]: data }));
  };

  return (
    <div>
      {/* Celebration overlay */}
      {showCelebration && (
        <WorkoutComplete
          completedSets={completedSets}
          totalSets={totalSets}
          duration={finalDuration}
          onClose={() => setShowCelebration(false)}
        />
      )}

      {/* GymMode full-screen overlay */}
      {sessionActive && (
        <GymMode
          day={day}
          logged={logged}
          onLog={handleLog}
          onEnd={sessionEnded ? () => setSessionActive(false) : endSession}
          startTime={sessionMeta?.startTime}
        />
      )}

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
        Back to Week
      </button>

      {/* Header */}
      <div style={{
        display: "flex",
        flexDirection: isMobile ? "column" : "row",
        justifyContent: "space-between",
        alignItems: isMobile ? "stretch" : "flex-start",
        marginBottom: isMobile ? 20 : 32,
        gap: isMobile ? 16 : 0,
      }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: isMobile ? 8 : 12, marginBottom: 8 }}>
            {onPrevDay && (
              <button onClick={onPrevDay} style={{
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
              {day.label}
            </h2>
            {onNextDay && (
              <button onClick={onNextDay} style={{
                width: 32, height: 32, borderRadius: 8, border: `1px solid ${t.border}`,
                background: t.surface, cursor: "pointer", display: "flex", alignItems: "center",
                justifyContent: "center", color: t.textMuted, flexShrink: 0,
              }}>
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                  <path d="M6 4L10 8L6 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </button>
            )}
            {pat && (
              <span style={{
                fontSize: 11,
                padding: "4px 10px",
                borderRadius: 6,
                background: t.surface2,
                color: t.textMuted,
                fontWeight: 500,
                border: `1px solid ${t.border}`,
              }}>
                {pat}
              </span>
            )}
          </div>
          <p style={{
            fontSize: isMobile ? 12 : 14,
            color: t.textDim,
            margin: 0,
            display: "flex",
            alignItems: "center",
            gap: isMobile ? 6 : 12,
            flexWrap: "wrap",
          }}>
            <span>{DAY_NAMES[day.date.getDay()]}, {MO_NAMES[day.date.getMonth()]} {day.date.getDate()}</span>
            <span style={{ color: t.border }}>|</span>
            <span>{day.exercises.length} exercises</span>
            <span style={{ color: t.border }}>|</span>
            <span>{totalSets} sets</span>
            {!isMobile && <><span style={{ color: t.border }}>|</span><span>{getDayVol(day).toLocaleString()} lbs</span></>}
          </p>
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexShrink: 0 }}>
          {isToday ? (
            <>
              {staleSession ? (
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ fontSize: 12, color: t.textDim }}>
                    Unfinished workout from {new Date(staleSession.startTime).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                  </span>
                  <button
                    onClick={() => { saveSessionMeta(dayKey, null); setSessionMeta(null); sessionMetaRef.current = null; setStaleSession(null); }}
                    style={{
                      padding: "8px 14px", borderRadius: 8,
                      border: `1px solid ${t.border}`, background: "transparent",
                      color: t.textMuted, fontSize: 12, fontWeight: 500, cursor: "pointer",
                    }}
                  >
                    Discard
                  </button>
                  <button
                    onClick={() => { setStaleSession(null); startSession(); }}
                    style={{
                      padding: "8px 14px", borderRadius: 8,
                      border: "none", background: t.ctaBg, color: t.ctaText,
                      fontSize: 12, fontWeight: 600, cursor: "pointer",
                    }}
                  >
                    Resume
                  </button>
                </div>
              ) : (
                <>
                  {hasLogs && !isMobile && (
                    <button
                      onClick={clearLogs}
                      style={{
                        padding: "10px 16px",
                        borderRadius: 8,
                        border: `1px solid ${t.border}`,
                        background: "transparent",
                        color: t.textMuted,
                        fontSize: 13,
                        fontWeight: 500,
                        cursor: "pointer",
                        transition: "all 0.15s ease",
                      }}
                    >
                      Clear Logs
                    </button>
                  )}
                  {sessionEnded && hasLogs ? (
                    <button
                      onClick={() => { setSessionActive(true); }}
                      style={{
                        padding: "12px 24px",
                        borderRadius: 8,
                        border: `1px solid ${t.border}`,
                        background: t.surface2,
                        color: t.text,
                        fontSize: 14,
                        fontWeight: 600,
                        cursor: "pointer",
                        transition: "all 0.15s ease",
                        flex: isMobile ? 1 : "none",
                      }}
                    >
                      Edit Log
                    </button>
                  ) : (
                    <button
                      onClick={startSession}
                      style={{
                        padding: "12px 24px",
                        borderRadius: 8,
                        border: "none",
                        background: t.ctaBg,
                        color: t.ctaText,
                        fontSize: 14,
                        fontWeight: 600,
                        cursor: "pointer",
                        transition: "all 0.15s ease",
                        flex: isMobile ? 1 : "none",
                      }}
                    >
                      {hasLogs ? "Resume Workout" : "Start Workout"}
                    </button>
                  )}
                </>
              )}
            </>
          ) : (
            <span style={{
              fontSize: 12,
              color: t.textDim,
              fontWeight: 500,
              padding: "10px 16px",
              background: t.surface2,
              borderRadius: 8,
              border: `1px solid ${t.border}`,
            }}>
              {dayDate < todayDate ? "Past workout" : "Upcoming workout"}
            </span>
          )}
        </div>
      </div>

      {/* Progress bar when there are logs */}
      {hasLogs && (
        <div style={{ 
          background: t.surface,
          border: `1px solid ${t.border}`,
          borderRadius: 12,
          padding: "16px 20px", 
          marginBottom: 24,
          boxShadow: t.shadow,
          display: "flex", 
          alignItems: "center", 
          gap: 20,
        }}>
          <div style={{ flex: 1 }}>
            <div style={{ 
              display: "flex", 
              justifyContent: "space-between", 
              alignItems: "center", 
              marginBottom: 8,
            }}>
              <span style={{ fontSize: 13, color: t.textMuted, fontWeight: 500 }}>
                Session progress
              </span>
              <span style={{ 
                fontSize: 14, 
                fontWeight: 600, 
                color: pct === 100 ? t.colors.success : t.text,
              }}>
                {completedSets}/{totalSets} sets ({pct}%)
              </span>
            </div>
            <div style={{ 
              height: 6, 
              borderRadius: 3, 
              background: t.surface3, 
              overflow: "hidden",
            }}>
              <div style={{ 
                height: "100%", 
                borderRadius: 3, 
                background: pct === 100 ? t.colors.success : t.text, 
                width: `${pct}%`, 
                transition: "width 0.3s ease",
              }} />
            </div>
          </div>
          {actualVol > 0 && (
            <div style={{ 
              textAlign: "right", 
              flexShrink: 0,
              paddingLeft: 20,
              borderLeft: `1px solid ${t.border}`,
            }}>
              <div style={{ fontSize: 18, fontWeight: 600, color: t.text }}>{actualVol.toLocaleString()}</div>
              <div style={{ fontSize: 11, color: t.textFaint, fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.05em" }}>lbs volume</div>
            </div>
          )}
        </div>
      )}

      {/* Exercise cards */}
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {(() => {
          const SS_COLORS = ["#8B5CF6", "#3B82F6", "#F59E0B", "#EF4444"];
          const ssGroups = getSupersetGroups(day.exercises);
          const exToGroup = new Map();
          ssGroups.forEach((indices, gid) => indices.forEach(idx => exToGroup.set(idx, gid)));
          const rendered = new Set();
          return day.exercises.map((entry, ei) => {
            if (rendered.has(ei)) return null;
            const ex = EXERCISES[entry.exercise_id];
            if (!ex) return null;
            const gid = exToGroup.get(ei);

            // ── Standalone exercise ──
            if (gid == null) {
              rendered.add(ei);
              return (
                <div key={ei} style={{ background: t.surface, border: `1px solid ${t.border}`, borderRadius: 12, boxShadow: t.shadow, overflow: "hidden" }}>
                  <div style={{ padding: "16px 20px", borderBottom: `1px solid ${t.border}`, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div>
                      <h3 style={{ fontSize: 15, fontWeight: 600, color: t.text, margin: 0, marginBottom: 8 }}>{ex.name}</h3>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        {ex.muscles.filter((m) => m.role === "direct").map((m) => {
                          const tier = config.muscleTiers[m.name];
                          return (
                            <span key={m.name} style={{ fontSize: 11, padding: "3px 8px", borderRadius: 4, background: tier === "priority" ? "rgba(34,197,94,0.08)" : t.surface2, color: tier === "priority" ? "#22C55E" : t.textMuted, fontWeight: tier === "priority" ? 600 : 500 }}>{m.name}</span>
                          );
                        })}
                      </div>
                    </div>
                    <span style={{ fontSize: 12, color: t.textDim, fontWeight: 500 }}>{entry.sets.length} sets</span>
                  </div>
                  <div style={{ padding: 16 }}>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      {entry.sets.map((s, si) => <SetPill key={si} set={s} idx={si} logged={logged[`${ei}_${si}`]} />)}
                    </div>
                  </div>
                </div>
              );
            }

            // ── Superset block ──
            const group = ssGroups.get(gid);
            if (group[0] !== ei) return null;
            group.forEach(idx => rendered.add(idx));

            const groupExercises = group.map((idx, gi) => {
              const e = day.exercises[idx];
              const exData = EXERCISES[e.exercise_id];
              const color = SS_COLORS[gi % SS_COLORS.length];
              const letter = String.fromCharCode(65 + gi);
              return { idx, entry: e, ex: exData, color, letter };
            });

            // Build zippered set array (custom order or default interleave)
            const customOrder = groupExercises[0]?.entry.supersetOrder;
            let zipped = [];
            if (customOrder && customOrder.length > 0) {
              zipped = customOrder
                .map(o => { const g = groupExercises.find(ge => ge.idx === o.ei); return g && o.si < g.entry.sets.length ? { g, set: g.entry.sets[o.si], si: o.si } : null; })
                .filter(Boolean);
              // Append any sets not in custom order
              groupExercises.forEach(g => { for (let si = 0; si < g.entry.sets.length; si++) { if (!zipped.some(z => z.g.idx === g.idx && z.si === si)) zipped.push({ g, set: g.entry.sets[si], si }); } });
            } else {
              const maxSets = Math.max(...groupExercises.map(g => g.entry.sets.length));
              for (let si = 0; si < maxSets; si++) {
                for (const g of groupExercises) {
                  if (si < g.entry.sets.length) zipped.push({ g, set: g.entry.sets[si], si });
                }
              }
            }

            return (
              <div key={`ss-${gid}`} style={{ background: t.surface, border: `1px solid ${t.border}`, borderRadius: 12, boxShadow: t.shadow, overflow: "hidden" }}>
                {/* Superset badge */}
                <div style={{ padding: "10px 16px", display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: 9, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", padding: "3px 8px", borderRadius: 6, background: "rgba(139,92,246,0.12)", color: "#8B5CF6" }}>Superset</span>
                </div>

                {/* A title (top) */}
                {(() => { const g = groupExercises[0]; return (
                  <div style={{ borderLeft: `3px solid ${g.color}`, background: `${g.color}10`, padding: "16px 20px", borderBottom: `1px solid ${t.border}`, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                        <span style={{ width: 22, height: 22, borderRadius: 6, display: "flex", alignItems: "center", justifyContent: "center", background: `${g.color}20`, color: g.color, fontSize: 12, fontWeight: 800, flexShrink: 0 }}>{g.letter}</span>
                        <h3 style={{ fontSize: 15, fontWeight: 600, color: t.text, margin: 0 }}>{g.ex?.name || g.entry.exercise_id}</h3>
                      </div>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginLeft: 30 }}>
                        {g.ex?.muscles.filter(m => m.role === "direct").map(m => {
                          const tier = config.muscleTiers[m.name];
                          return <span key={m.name} style={{ fontSize: 11, padding: "3px 8px", borderRadius: 4, background: tier === "priority" ? "rgba(34,197,94,0.08)" : t.surface2, color: tier === "priority" ? "#22C55E" : t.textMuted, fontWeight: tier === "priority" ? 600 : 500 }}>{m.name}</span>;
                        })}
                      </div>
                    </div>
                    <span style={{ fontSize: 12, color: t.textDim, fontWeight: 500 }}>{g.entry.sets.length} sets</span>
                  </div>
                ); })()}

                {/* Zippered set pills (middle) */}
                <div style={{ padding: "12px 16px" }}>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {zipped.map((z, zi) => <SetPill key={`${z.g.letter}-${z.si}`} set={z.set} idx={z.si} logged={logged[`${z.g.idx}_${z.si}`]} accentColor={z.g.color} />)}
                  </div>
                </div>

                {/* B title (bottom) */}
                {groupExercises.slice(1).map(g => (
                  <div key={g.letter} style={{ borderLeft: `3px solid ${g.color}`, background: `${g.color}10`, padding: "16px 20px", borderTop: `1px solid ${t.border}`, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                        <span style={{ width: 22, height: 22, borderRadius: 6, display: "flex", alignItems: "center", justifyContent: "center", background: `${g.color}20`, color: g.color, fontSize: 12, fontWeight: 800, flexShrink: 0 }}>{g.letter}</span>
                        <h3 style={{ fontSize: 15, fontWeight: 600, color: t.text, margin: 0 }}>{g.ex?.name || g.entry.exercise_id}</h3>
                      </div>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginLeft: 30 }}>
                        {g.ex?.muscles.filter(m => m.role === "direct").map(m => {
                          const tier = config.muscleTiers[m.name];
                          return <span key={m.name} style={{ fontSize: 11, padding: "3px 8px", borderRadius: 4, background: tier === "priority" ? "rgba(34,197,94,0.08)" : t.surface2, color: tier === "priority" ? "#22C55E" : t.textMuted, fontWeight: tier === "priority" ? 600 : 500 }}>{m.name}</span>;
                        })}
                      </div>
                    </div>
                    <span style={{ fontSize: 12, color: t.textDim, fontWeight: 500 }}>{g.entry.sets.length} sets</span>
                  </div>
                ))}
              </div>
            );
          });
        })()}
      </div>
    </div>
  );
}
