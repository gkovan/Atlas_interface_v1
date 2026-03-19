import { useState, useEffect, useRef } from "react";
import { useTheme } from "../context/theme.js";
import { EXERCISES } from "../data/exercise-data.js";
import { MUSCLE_COLORS } from "../utils/helpers.js";
import { getSupersetGroups } from "../utils/plan-engine.js";
import { useIsMobile } from "../hooks/useIsMobile.js";
import { MiniBar } from "./shared.jsx";

/* ── Helpers ──────────────────────────────────────────────────── */

function rpeColor(v) {
  if (v <= 7) return "#22C55E";
  if (v === 8) return "#F59E0B";
  if (v === 9) return "#F97316";
  return "#EF4444";
}

/* ── Inline Rest Timer (right panel) ─────────────────────────── */

function InlineRestTimer({ duration = 90, onDone, paused }) {
  const t = useTheme();
  const [remaining, setRemaining] = useState(duration);

  useEffect(() => {
    if (remaining <= 0 || paused) return;
    const id = setInterval(() => setRemaining((r) => r - 1), 1000);
    return () => clearInterval(id);
  }, [remaining, paused]);

  const pct = (remaining / duration) * 100;
  const mins = Math.floor(remaining / 60);
  const secs = remaining % 60;
  const done = remaining <= 0;

  return (
    <div>
      <div style={{ height: 3, background: t.surface3, borderRadius: 2, overflow: "hidden", marginBottom: 10 }}>
        <div style={{ height: "100%", background: done ? "#22C55E" : "#3B82F6", width: `${pct}%`, transition: "width 1s linear" }} />
      </div>
      <div style={{ fontSize: 36, fontWeight: 700, color: done ? "#22C55E" : remaining <= 10 ? "#EF4444" : t.text, marginBottom: 10 }}>
        {mins}:{String(secs).padStart(2, "0")}
      </div>
      <div style={{ display: "flex", gap: 6 }}>
        <button onClick={onDone} style={{ flex: 1, padding: "8px", borderRadius: 8, border: `1px solid ${t.borderLight}`, background: "transparent", color: t.textMuted, fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
          Skip
        </button>
        {done && (
          <button onClick={onDone} style={{ flex: 1, padding: "8px", borderRadius: 8, border: "none", background: "#22C55E", color: "#000", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
            Go!
          </button>
        )}
      </div>
    </div>
  );
}

/* ── GymLogModal ──────────────────────────────────────────────── */

function GymLogModal({ exercise, setData, idx, onConfirm, onCancel }) {
  const t = useTheme();
  const ex = EXERCISES[exercise.exercise_id];
  const [w, setW] = useState(String(setData.w));
  const [r, setR] = useState(String(setData.r));
  const [rpe, setRpe] = useState(null);

  const iStyle = {
    background: t.surface2,
    border: `1px solid ${t.borderLight}`,
    borderRadius: 10,
    color: t.text,
    fontSize: 28,
    fontWeight: 700,
    padding: "14px 16px",
    width: "100%",
    textAlign: "center",
    outline: "none",
  };

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 220, display: "flex", flexDirection: "column", justifyContent: "flex-end" }}>
      <div onClick={onCancel} style={{ flex: 1, background: "rgba(0,0,0,0.55)" }} />
      <div style={{
        background: t.surface,
        borderRadius: "20px 20px 0 0",
        padding: "20px 24px 36px",
        borderTop: `1px solid ${t.borderLight}`,
        boxShadow: "0 -12px 40px rgba(0,0,0,0.45)",
      }}>
        <div style={{ width: 36, height: 4, borderRadius: 2, background: t.borderLight, margin: "0 auto 20px" }} />
        <div style={{ fontSize: 12, color: t.textMuted, marginBottom: 4 }}>Log Set {idx + 1}</div>
        <div style={{ fontSize: 20, fontWeight: 700, color: t.text, marginBottom: 2 }}>{ex?.name}</div>
        <div style={{ fontSize: 12, color: t.textDim, marginBottom: 22 }}>
          Target: {setData.w > 0 ? `${setData.w} \u00d7 ${setData.r}` : `BW \u00d7 ${setData.r}`}
        </div>

        {/* weight + reps side by side */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 20 }}>
          <div>
            <label style={{ fontSize: 11, color: t.textDim, display: "block", marginBottom: 6 }}>WEIGHT (lbs)</label>
            <input type="number" value={w} onChange={(e) => setW(e.target.value)} style={iStyle} />
          </div>
          <div>
            <label style={{ fontSize: 11, color: t.textDim, display: "block", marginBottom: 6 }}>REPS</label>
            <input type="number" value={r} onChange={(e) => setR(e.target.value)} style={iStyle} />
          </div>
        </div>

        {/* RPE 6–10 tap row */}
        <div style={{ marginBottom: 24 }}>
          <div style={{ fontSize: 11, color: t.textDim, marginBottom: 8 }}>RPE (optional)</div>
          <div style={{ display: "flex", gap: 6 }}>
            {[6, 7, 8, 9, 10].map((v) => (
              <button
                key={v}
                onClick={() => setRpe(v === rpe ? null : v)}
                style={{
                  flex: 1, padding: "11px 4px", borderRadius: 8,
                  border: `1px solid ${rpe === v ? rpeColor(v) : t.borderLight}`,
                  background: rpe === v ? `${rpeColor(v)}20` : "transparent",
                  color: rpe === v ? rpeColor(v) : t.textMuted,
                  fontSize: 14, fontWeight: 700, cursor: "pointer", transition: "all 0.12s",
                }}
              >{v}</button>
            ))}
          </div>
        </div>

        <div style={{ display: "flex", gap: 10 }}>
          <button onClick={onCancel} style={{ flex: 1, padding: 14, borderRadius: 12, border: `1px solid ${t.borderLight}`, background: "transparent", color: t.textMuted, fontSize: 14, fontWeight: 600, cursor: "pointer" }}>Cancel</button>
          <button onClick={() => onConfirm(Number(w), Number(r), rpe)} style={{ flex: 2, padding: 14, borderRadius: 12, border: "none", background: "#3B82F6", color: "#fff", fontSize: 14, fontWeight: 700, cursor: "pointer" }}>Log Set</button>
        </div>
      </div>
    </div>
  );
}

/* ── GymSetPill ───────────────────────────────────────────────── */

function GymSetPill({ set, idx, logged, onLog, isNext }) {
  const t = useTheme();
  const isL = logged != null;
  const hit = isL && logged.reps >= set.r;
  const up = isL && logged.w > set.w;
  const canLog = !isL && isNext;

  let bc = t.borderLight, bg = "transparent", tc = t.textMuted, icon = "";
  if (isL && hit && !up) { bc = "#22C55E"; bg = "rgba(34,197,94,0.06)"; tc = "#22C55E"; icon = " \u2713"; }
  else if (isL && up)    { bc = "#F59E0B"; bg = "rgba(245,158,11,0.06)";  tc = "#F59E0B"; icon = " \u2191"; }
  else if (isL && !hit)  { bc = "#EF4444"; bg = "rgba(239,68,68,0.06)";   tc = "#EF4444"; icon = " \u2717"; }
  else if (canLog)       { bc = "#3B82F6"; bg = "rgba(59,130,246,0.06)";   tc = "#3B82F6"; }

  const dw = isL ? logged.w : set.w;
  const dr = isL ? logged.reps : set.r;

  return (
    <button
      onClick={() => canLog && onLog()}
      style={{
        border: `1px solid ${bc}`, background: bg, color: tc, borderRadius: 10,
        padding: "12px 14px", fontSize: 13,
        cursor: canLog ? "pointer" : "default", minWidth: 88, textAlign: "center",
        transition: "all 0.15s", position: "relative",
        opacity: !isL && !isNext ? 0.4 : 1,
      }}
    >
      <div style={{ fontSize: 10, opacity: 0.6, marginBottom: 4 }}>Set {idx + 1}</div>
      <div style={{ fontWeight: 700 }}>
        {dw > 0 ? `${dw} \u00d7 ${dr}` : `BW \u00d7 ${dr}`}{icon}
      </div>
      {isL && logged.rpe != null && (
        <div style={{
          position: "absolute", top: -7, right: -7,
          fontSize: 9, fontWeight: 800,
          background: rpeColor(logged.rpe), color: "#000",
          borderRadius: 6, padding: "2px 5px", lineHeight: 1,
        }}>
          {logged.rpe}
        </div>
      )}
    </button>
  );
}

/* ── GymMode ──────────────────────────────────────────────────── */

export default function GymMode({ day, logged, onLog, onEnd, startTime }) {
  const t = useTheme();
  const isMobile = useIsMobile();
  const [modal, setModal] = useState(null);
  const [restActive, setRestActive] = useState(false);
  const [paused, setPaused] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  const isEditMode = !startTime;

  // effectiveStart adjusts when pausing/resuming so the clock stays continuous
  const effectiveStartRef = useRef(startTime ? new Date(startTime) : new Date());

  useEffect(() => {
    if (paused || isEditMode) return;
    const tick = () => setElapsed(Math.max(0, Math.floor((new Date() - effectiveStartRef.current) / 1000)));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [paused, isEditMode]);

  const togglePause = () => {
    if (paused) {
      // Resume: shift effectiveStart forward so we continue from where we froze
      effectiveStartRef.current = new Date(Date.now() - elapsed * 1000);
      setPaused(false);
    } else {
      setPaused(true);
    }
  };

  const totalSets = day.exercises.reduce((acc, e) => acc + e.sets.length, 0);
  const completedSets = Object.keys(logged).length;
  const pct = totalSets > 0 ? Math.round((completedSets / totalSets) * 100) : 0;

  // Build superset groups: Map<groupId, exerciseIndex[]>
  const ssGroups = getSupersetGroups(day.exercises);
  // Reverse map: exerciseIndex → groupId
  const exToGroup = new Map();
  ssGroups.forEach((indices, gid) => indices.forEach(idx => exToGroup.set(idx, gid)));

  // Build ordered set sequence: for supersets, interleave sets (A1, B1, A2, B2, ...)
  // For standalone exercises, just go set by set
  const setOrder = [];
  const visited = new Set();
  for (let ei = 0; ei < day.exercises.length; ei++) {
    if (visited.has(ei)) continue;
    const gid = exToGroup.get(ei);
    if (gid != null) {
      const group = ssGroups.get(gid);
      group.forEach(idx => visited.add(idx));
      // Use custom order if available, otherwise default interleave
      const customOrder = day.exercises[group[0]]?.supersetOrder;
      if (customOrder && customOrder.length > 0) {
        // Custom order: filter to valid entries, append any missing
        const ordered = customOrder
          .filter(o => group.includes(o.ei) && o.si < day.exercises[o.ei].sets.length);
        // Append any sets not in custom order
        group.forEach(idx => {
          for (let si = 0; si < day.exercises[idx].sets.length; si++) {
            if (!ordered.some(o => o.ei === idx && o.si === si)) ordered.push({ ei: idx, si });
          }
        });
        ordered.forEach((o, oi) => {
          setOrder.push({ ei: o.ei, si: o.si, isSuperset: true, isLastInGroup: oi === ordered.length - 1 || ordered[oi + 1]?.ei !== o.ei });
        });
      } else {
        const maxSets = Math.max(...group.map(idx => day.exercises[idx].sets.length));
        for (let si = 0; si < maxSets; si++) {
          group.forEach(idx => {
            if (si < day.exercises[idx].sets.length) {
              setOrder.push({ ei: idx, si, isSuperset: true, isLastInGroup: idx === group[group.length - 1] });
            }
          });
        }
      }
    } else {
      visited.add(ei);
      for (let si = 0; si < day.exercises[ei].sets.length; si++) {
        setOrder.push({ ei, si, isSuperset: false, isLastInGroup: true });
      }
    }
  }

  // Find the next unlogged set key following superset-interleaved order
  let nextSetKey = null;
  let nextIsLastInGroup = true;
  for (const step of setOrder) {
    const key = `${step.ei}_${step.si}`;
    if (logged[key] == null) {
      nextSetKey = key;
      nextIsLastInGroup = step.isLastInGroup;
      break;
    }
  }

  const hrs = Math.floor(elapsed / 3600);
  const mins = Math.floor((elapsed % 3600) / 60);
  const secs = elapsed % 60;
  const clockStr = hrs > 0
    ? `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
    : `${mins}:${String(secs).padStart(2, "0")}`;

  // Muscles hit so far (direct only) from logged exercises
  const hitMuscles = {};
  day.exercises.forEach((entry, ei) => {
    const ex = EXERCISES[entry.exercise_id];
    if (!ex) return;
    const loggedSets = entry.sets.filter((_, si) => logged[`${ei}_${si}`] != null).length;
    if (loggedSets === 0) return;
    ex.muscles.filter((m) => m.role === "direct").forEach((m) => {
      hitMuscles[m.name] = (hitMuscles[m.name] || 0) + loggedSets * m.contribution;
    });
  });
  const hitEntries = Object.entries(hitMuscles).sort((a, b) => b[1] - a[1]);
  const maxHit = hitEntries[0]?.[1] || 1;

  const handleLog = (w, r, rpe) => {
    const key = `${modal.exIdx}_${modal.setIdx}`;
    onLog(key, { w, reps: r, rpe, completed: r >= modal.set.r, ts: new Date().toISOString() });
    setModal(null);
    // Only start rest timer after the last exercise in a superset group (or for standalone exercises)
    // For mid-superset sets, skip rest so user moves straight to the partner exercise
    const gid = exToGroup.get(modal.exIdx);
    if (gid != null) {
      const group = ssGroups.get(gid);
      const isLast = modal.exIdx === group[group.length - 1];
      setRestActive(isLast);
    } else {
      setRestActive(true);
    }
  };

  return (
    <div style={{
      position: "fixed", inset: 0, background: t.bg, zIndex: 200,
      display: "flex", flexDirection: "column", overflow: "hidden",
    }}>

      {/* ── Sticky header (full width) ── */}
      <div style={{
        background: t.surface, borderBottom: `1px solid ${t.borderLight}`,
        padding: "14px 20px 10px", flexShrink: 0,
      }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <div>
            <div style={{ fontSize: 12, color: t.textDim }}>{day.label}</div>
            <div style={{ fontSize: 13, fontWeight: 600, color: pct === 100 ? "#22C55E" : "#3B82F6" }}>
              {completedSets}/{totalSets} sets &middot; {pct}%
            </div>
          </div>
          <button
            onClick={onEnd}
            style={{
              padding: "8px 18px", borderRadius: 8,
              border: `1px solid ${t.borderLight}`, background: "transparent",
              color: t.textMuted, fontSize: 13, fontWeight: 600, cursor: "pointer",
              letterSpacing: 0.3,
            }}
          >{isEditMode ? "Done" : "Exit"}</button>
        </div>
        {/* progress bar */}
        <div style={{ height: 2, background: t.surface3, borderRadius: 2, overflow: "hidden" }}>
          <div style={{
            height: "100%", background: pct === 100 ? "#22C55E" : "#3B82F6",
            width: `${pct}%`, transition: "width 0.3s",
          }} />
        </div>
      </div>

      {/* ── Mobile: inline rest timer (shown between exercises) ── */}
      {isMobile && restActive && (
        <div style={{
          padding: "12px 20px",
          background: t.surface,
          borderBottom: `1px solid ${t.borderLight}`,
          flexShrink: 0,
        }}>
          <InlineRestTimer paused={paused} onDone={() => setRestActive(false)} />
        </div>
      )}

      {/* ── Mobile: session clock bar ── */}
      {isMobile && !isEditMode && (
        <div style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "8px 20px",
          background: t.surface,
          borderBottom: `1px solid ${t.borderLight}`,
          flexShrink: 0,
        }}>
          <span style={{ fontSize: 18, fontWeight: 700, color: paused ? t.textMuted : t.text, letterSpacing: -0.5 }}>{clockStr}</span>
          <button onClick={togglePause} data-compact="true" style={{
            padding: "6px 14px", borderRadius: 6,
            border: `1px solid ${t.borderLight}`, background: "transparent",
            color: t.textMuted, fontSize: 11, fontWeight: 600, cursor: "pointer",
          }}>
            {paused ? "\u25B6 Resume" : "\u23F8 Pause"}
          </button>
        </div>
      )}

      {/* ── Content row ── */}
      <div style={{ flex: 1, display: "flex", overflow: "hidden" }}>

        {/* Left: scrollable exercise list */}
        <div style={{ flex: 1, overflowY: "auto", padding: isMobile ? "12px 16px 40px" : "16px 20px 40px" }}>
          {(() => {
            const SS_COLORS = ["#8B5CF6", "#3B82F6", "#F59E0B", "#EF4444"];
            const rendered = new Set();
            return day.exercises.map((entry, ei) => {
              if (rendered.has(ei)) return null;
              const gid = exToGroup.get(ei);

              // ── Standalone exercise (no superset) ──
              if (gid == null) {
                rendered.add(ei);
                const ex = EXERCISES[entry.exercise_id];
                if (!ex) return null;
                const loggedCount = entry.sets.filter((_, si) => logged[`${ei}_${si}`] != null).length;
                const allDone = loggedCount === entry.sets.length;
                return (
                  <div key={ei} style={{
                    background: allDone ? "rgba(34,197,94,0.04)" : t.surface,
                    border: `1px solid ${allDone ? "rgba(34,197,94,0.2)" : t.border}`,
                    borderRadius: 14, padding: 20, marginBottom: 10, transition: "all 0.2s",
                  }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 14 }}>
                      <div>
                        <div style={{ fontSize: 17, fontWeight: 700, color: allDone ? "#22C55E" : t.text }}>{ex.name}</div>
                        <div style={{ display: "flex", gap: 4, marginTop: 6, flexWrap: "wrap" }}>
                          {ex.muscles.filter((m) => m.role === "direct").map((m) => (
                            <span key={m.name} style={{ fontSize: 10, padding: "2px 8px", borderRadius: 8, background: `${MUSCLE_COLORS[m.name] || "#666"}18`, color: MUSCLE_COLORS[m.name] || "#888" }}>{m.name}</span>
                          ))}
                        </div>
                      </div>
                      <div style={{ fontSize: 11, color: allDone ? "#22C55E" : t.textFaint }}>{loggedCount}/{entry.sets.length}</div>
                    </div>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      {entry.sets.map((s, si) => {
                        const key = `${ei}_${si}`;
                        return <GymSetPill key={si} set={s} idx={si} logged={logged[key]} isNext={key === nextSetKey} onLog={() => setModal({ exercise: entry, set: s, exIdx: ei, setIdx: si })} />;
                      })}
                    </div>
                  </div>
                );
              }

              // ── Superset block: zippered view ──
              const group = ssGroups.get(gid);
              if (group[0] !== ei) return null; // only render once, on first exercise
              group.forEach(idx => rendered.add(idx));

              const groupExercises = group.map((idx, gi) => {
                const e = day.exercises[idx];
                const ex = EXERCISES[e.exercise_id];
                const color = SS_COLORS[gi % SS_COLORS.length];
                const letter = String.fromCharCode(65 + gi);
                const startSet = (e.supersetStartSet || 1) - 1; // 0-indexed
                return { idx, entry: e, ex, color, letter, startSet };
              });

              // Calculate total logged for the group
              const groupTotalSets = group.reduce((s, idx) => s + day.exercises[idx].sets.length, 0);
              const groupLoggedSets = group.reduce((s, idx) => s + day.exercises[idx].sets.filter((_, si) => logged[`${idx}_${si}`] != null).length, 0);
              const groupAllDone = groupLoggedSets === groupTotalSets;

              // Determine max sets and the superset start point
              const maxSets = Math.max(...groupExercises.map(g => g.entry.sets.length));
              const supersetStart = Math.max(...groupExercises.map(g => g.startSet));

              // Separate standalone sets from zippered sets
              const standaloneCount = supersetStart;
              const zipperedCount = maxSets - standaloneCount;

              return (
                <div key={`ss-${gid}`} style={{
                  background: groupAllDone ? "rgba(34,197,94,0.04)" : t.surface,
                  border: `1px solid ${groupAllDone ? "rgba(34,197,94,0.2)" : t.border}`,
                  borderLeft: "3px solid #8B5CF6",
                  borderRadius: 14, padding: 20, marginBottom: 10, transition: "all 0.2s",
                }}>
                  {/* Superset header */}
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
                    <span style={{
                      fontSize: 9, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em",
                      padding: "3px 8px", borderRadius: 6,
                      background: "rgba(139,92,246,0.12)", color: "#8B5CF6",
                    }}>Superset</span>
                    <span style={{ fontSize: 11, color: t.textFaint }}>{groupLoggedSets}/{groupTotalSets} sets</span>
                  </div>

                  {/* Standalone sets before superset starts */}
                  {standaloneCount > 0 && (
                    <div style={{ marginBottom: 12 }}>
                      {groupExercises.map(g => (
                        <div key={g.idx} style={{ marginBottom: 10 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                            <span style={{ width: 20, height: 20, borderRadius: 6, display: "flex", alignItems: "center", justifyContent: "center", background: `${g.color}20`, color: g.color, fontSize: 11, fontWeight: 800, flexShrink: 0 }}>{g.letter}</span>
                            <span style={{ fontSize: 13, fontWeight: 600, color: t.text }}>{g.ex?.name || g.entry.exercise_id}</span>
                          </div>
                          <div style={{ display: "flex", flexDirection: "column", gap: 2, paddingLeft: 28 }}>
                            {Array.from({ length: Math.min(standaloneCount, g.entry.sets.length) }, (_, si) => {
                              const set = g.entry.sets[si];
                              const key = `${g.idx}_${si}`;
                              const isLogged = logged[key] != null;
                              const isNext = key === nextSetKey;
                              return (
                                <div key={key} style={{
                                  display: "flex", alignItems: "center", gap: 10,
                                  padding: "8px 10px", borderRadius: 8,
                                  background: isLogged ? `${g.color}08` : isNext ? `${g.color}06` : "transparent",
                                  border: isNext ? `1px solid ${g.color}40` : "1px solid transparent",
                                  cursor: !isLogged && isNext ? "pointer" : "default",
                                  transition: "all 0.15s",
                                }} onClick={() => !isLogged && isNext && setModal({ exercise: g.entry, set, exIdx: g.idx, setIdx: si })}>
                                  <span style={{ fontSize: 11, color: t.textDim, width: 36, flexShrink: 0 }}>Set {si + 1}</span>
                                  <span style={{ fontSize: 13, fontWeight: 600, color: isLogged ? g.color : t.text, flex: 1 }}>
                                    {isLogged
                                      ? `${logged[key].w > 0 ? logged[key].w : "BW"} \u00d7 ${logged[key].reps}${logged[key].rpe ? ` @${logged[key].rpe}` : ""}`
                                      : `${set.w > 0 ? set.w : "BW"} \u00d7 ${set.r}`
                                    }
                                  </span>
                                  {isLogged ? (
                                    <span style={{ fontSize: 12, color: logged[key].completed ? "#22C55E" : "#EF4444" }}>{logged[key].completed ? "\u2713" : "\u2717"}</span>
                                  ) : isNext ? (
                                    <span style={{ fontSize: 10, fontWeight: 700, color: g.color, padding: "3px 8px", borderRadius: 6, background: `${g.color}15` }}>LOG</span>
                                  ) : (
                                    <span style={{ fontSize: 12, color: t.textFaint, opacity: 0.4 }}>\u2022</span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                      <div style={{ display: "flex", alignItems: "center", gap: 8, margin: "8px 0 4px", opacity: 0.5 }}>
                        <div style={{ flex: 1, height: 1, background: t.borderLight }} />
                        <span style={{ fontSize: 9, color: "#8B5CF6", fontWeight: 600, textTransform: "uppercase" }}>Superset starts</span>
                        <div style={{ flex: 1, height: 1, background: t.borderLight }} />
                      </div>
                    </div>
                  )}

                  {/* Zippered rows with labels top/bottom */}
                  <div style={{ overflowX: "auto", display: "flex", flexDirection: "column", gap: 6 }}>
                    {groupExercises.map((g, gi) => {
                      const offset = gi * 40;
                      return (
                        <div key={g.idx} style={{ marginLeft: offset }}>
                          {/* Label above for even-indexed exercises */}
                          {gi % 2 === 0 && (
                            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                              <span style={{ width: 20, height: 20, borderRadius: 6, display: "flex", alignItems: "center", justifyContent: "center", background: `${g.color}20`, color: g.color, fontSize: 11, fontWeight: 800, flexShrink: 0 }}>{g.letter}</span>
                              <span style={{ fontSize: 14, fontWeight: 600, color: t.text }}>{g.ex?.name || g.entry.exercise_id}</span>
                              <div style={{ display: "flex", gap: 3, marginLeft: 4 }}>
                                {g.ex?.muscles.filter(m => m.role === "direct").map(m => (
                                  <span key={m.name} style={{ fontSize: 9, padding: "1px 6px", borderRadius: 6, background: `${MUSCLE_COLORS[m.name] || "#666"}18`, color: MUSCLE_COLORS[m.name] || "#888" }}>{m.name}</span>
                                ))}
                              </div>
                            </div>
                          )}
                          {/* Outlined pill container */}
                          <div style={{
                            border: `1px solid ${g.color}30`,
                            borderRadius: 10,
                            padding: "6px 8px",
                            background: `${g.color}04`,
                            display: "flex", gap: 6, flexWrap: "wrap",
                          }}>
                            {Array.from({ length: zipperedCount }, (_, zi) => {
                              const si = standaloneCount + zi;
                              if (si >= g.entry.sets.length) return null;
                              const set = g.entry.sets[si];
                              const key = `${g.idx}_${si}`;
                              const isLogged = logged[key] != null;
                              const isNext = key === nextSetKey;
                              return (
                                <div key={key} style={{
                                  padding: "8px 10px", borderRadius: 8,
                                  background: isLogged ? `${g.color}08` : isNext ? `${g.color}06` : "transparent",
                                  border: isNext ? `1px solid ${g.color}40` : "1px solid transparent",
                                  cursor: !isLogged && isNext ? "pointer" : "default",
                                  transition: "all 0.15s",
                                  textAlign: "center",
                                  minWidth: 70,
                                }} onClick={() => !isLogged && isNext && setModal({ exercise: g.entry, set, exIdx: g.idx, setIdx: si })}>
                                  <div style={{ fontSize: 10, opacity: 0.7, marginBottom: 2, fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.05em", color: t.textDim }}>
                                    Set {si + 1}
                                  </div>
                                  <div style={{ fontSize: 13, fontWeight: 600, color: isLogged ? g.color : t.text, display: "flex", alignItems: "center", justifyContent: "center", gap: 4 }}>
                                    {isLogged
                                    ? `${logged[key].w > 0 ? logged[key].w : "BW"} \u00d7 ${logged[key].reps}${logged[key].rpe ? ` @${logged[key].rpe}` : ""}`
                                    : `${set.w > 0 ? set.w : "BW"} \u00d7 ${set.r}`
                                  }
                                  {isLogged ? (
                                    <span style={{ fontSize: 12, color: logged[key].completed ? "#22C55E" : "#EF4444" }}>{logged[key].completed ? "\u2713" : "\u2717"}</span>
                                  ) : isNext ? (
                                    <span style={{ fontSize: 10, fontWeight: 700, color: g.color, padding: "2px 6px", borderRadius: 6, background: `${g.color}15` }}>LOG</span>
                                  ) : null}
                                </div>
                              </div>
                            );
                          })}
                          </div>
                          {/* Label below for odd-indexed exercises */}
                          {gi % 2 === 1 && (
                            <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 8, marginTop: 6 }}>
                              <div style={{ display: "flex", gap: 3, marginRight: 4 }}>
                                {g.ex?.muscles.filter(m => m.role === "direct").map(m => (
                                  <span key={m.name} style={{ fontSize: 9, padding: "1px 6px", borderRadius: 6, background: `${MUSCLE_COLORS[m.name] || "#666"}18`, color: MUSCLE_COLORS[m.name] || "#888" }}>{m.name}</span>
                                ))}
                              </div>
                              <span style={{ fontSize: 14, fontWeight: 600, color: t.text }}>{g.ex?.name || g.entry.exercise_id}</span>
                              <span style={{ width: 20, height: 20, borderRadius: 6, display: "flex", alignItems: "center", justifyContent: "center", background: `${g.color}20`, color: g.color, fontSize: 11, fontWeight: 800, flexShrink: 0 }}>{g.letter}</span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            });
          })()}
        </div>

        {/* Right: sticky dashboard panel — desktop only */}
        {!isMobile && <div style={{
          width: 272, flexShrink: 0,
          background: t.surface, borderLeft: `1px solid ${t.borderLight}`,
          padding: 20, display: "flex", flexDirection: "column", gap: 20, overflowY: "auto",
        }}>

          {/* Session clock (hidden in edit mode) */}
          {!isEditMode && (
            <div>
              <div style={{ fontSize: 12, color: t.textMuted, marginBottom: 8 }}>Session Time</div>
              <div style={{ fontSize: 38, fontWeight: 700, color: paused ? t.textMuted : t.text, marginBottom: 10, letterSpacing: -1 }}>
                {clockStr}
              </div>
              <button onClick={togglePause} style={{
                width: "100%", padding: "8px 0", borderRadius: 8,
                border: `1px solid ${t.borderLight}`, background: "transparent",
                color: t.textMuted, fontSize: 12, fontWeight: 600, cursor: "pointer",
              }}>
                {paused ? "\u25B6 Resume" : "\u23F8 Pause"}
              </button>
            </div>
          )}
          {isEditMode && (
            <div style={{ fontSize: 13, color: t.textMuted, fontWeight: 600 }}>
              Editing Log
            </div>
          )}

          {/* Muscles hit */}
          {hitEntries.length > 0 && (
            <div>
              <div style={{ fontSize: 12, color: t.textMuted, marginBottom: 10 }}>Muscles Hit</div>
              {hitEntries.map(([m, v]) => (
                <MiniBar key={m} name={m} sets={parseFloat(v.toFixed(1))} max={maxHit} />
              ))}
            </div>
          )}

          {/* Rest timer */}
          {restActive && (
            <div>
              <div style={{ fontSize: 12, color: t.textMuted, marginBottom: 8 }}>Rest Timer</div>
              <InlineRestTimer paused={paused} onDone={() => setRestActive(false)} />
            </div>
          )}

          {/* End session / Done — pushed to bottom */}
          <div style={{ marginTop: "auto" }}>
            {isEditMode ? (
              <button onClick={onEnd} style={{
                width: "100%", padding: "12px 0", borderRadius: 10,
                border: `1px solid ${t.borderLight}`,
                background: "transparent",
                color: t.textMuted, fontSize: 13, fontWeight: 700, cursor: "pointer",
              }}>
                Done Editing
              </button>
            ) : (
              <button onClick={onEnd} style={{
                width: "100%", padding: "12px 0", borderRadius: 10,
                border: "1px solid rgba(239,68,68,0.3)",
                background: "rgba(239,68,68,0.06)",
                color: "#EF4444", fontSize: 13, fontWeight: 700, cursor: "pointer",
              }}>
                End Session
              </button>
            )}
          </div>
        </div>}

      </div>

      {modal && (
        <GymLogModal
          exercise={modal.exercise} setData={modal.set} idx={modal.setIdx}
          onConfirm={handleLog} onCancel={() => setModal(null)}
        />
      )}
    </div>
  );
}
