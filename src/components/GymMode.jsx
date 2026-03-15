import { useState, useEffect, useRef } from "react";
import { useTheme } from "../context/theme.js";
import { EXERCISES } from "../data/exercise-data.js";
import { MUSCLE_COLORS } from "../utils/helpers.js";
import { getSupersetGroups } from "../utils/plan-engine.js";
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
      // Interleave: for each set round, go through each exercise in the group
      const maxSets = Math.max(...group.map(idx => day.exercises[idx].sets.length));
      for (let si = 0; si < maxSets; si++) {
        group.forEach(idx => {
          if (si < day.exercises[idx].sets.length) {
            setOrder.push({ ei: idx, si, isSuperset: true, isLastInGroup: idx === group[group.length - 1] });
          }
        });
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

      {/* ── Content row ── */}
      <div style={{ flex: 1, display: "flex", overflow: "hidden" }}>

        {/* Left: scrollable exercise list */}
        <div style={{ flex: 1, overflowY: "auto", padding: "16px 20px 40px" }}>
          {day.exercises.map((entry, ei) => {
            const ex = EXERCISES[entry.exercise_id];
            if (!ex) return null;
            const loggedCount = entry.sets.filter((_, si) => logged[`${ei}_${si}`] != null).length;
            const allDone = loggedCount === entry.sets.length;
            const gid = exToGroup.get(ei);
            const isFirstInGroup = gid != null && ssGroups.get(gid)[0] === ei;

            return (
              <div key={ei} style={{
                background: allDone ? "rgba(34,197,94,0.04)" : t.surface,
                border: `1px solid ${allDone ? "rgba(34,197,94,0.2)" : t.border}`,
                borderRadius: 14, padding: 20,
                marginBottom: gid != null && !isFirstInGroup ? 0 : 10,
                marginTop: gid != null && !isFirstInGroup ? -1 : 0,
                borderTopLeftRadius: gid != null && !isFirstInGroup ? 0 : 14,
                borderTopRightRadius: gid != null && !isFirstInGroup ? 0 : 14,
                borderBottomLeftRadius: gid != null && ssGroups.get(gid)[ssGroups.get(gid).length - 1] !== ei ? 0 : 14,
                borderBottomRightRadius: gid != null && ssGroups.get(gid)[ssGroups.get(gid).length - 1] !== ei ? 0 : 14,
                transition: "all 0.2s",
              }}>
                {/* Superset badge - show on first exercise in group */}
                {isFirstInGroup && (
                  <div style={{
                    display: "inline-block",
                    fontSize: 9, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em",
                    padding: "3px 8px", borderRadius: 6,
                    background: "rgba(139,92,246,0.12)", color: "#8B5CF6",
                    marginBottom: 10,
                  }}>
                    Superset
                  </div>
                )}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 14 }}>
                  <div>
                    <div style={{ fontSize: 17, fontWeight: 700, color: allDone ? "#22C55E" : t.text }}>{ex.name}</div>
                    <div style={{ display: "flex", gap: 4, marginTop: 6, flexWrap: "wrap" }}>
                      {ex.muscles.filter((m) => m.role === "direct").map((m) => (
                        <span key={m.name} style={{ fontSize: 10, padding: "2px 8px", borderRadius: 8, background: `${MUSCLE_COLORS[m.name] || "#666"}18`, color: MUSCLE_COLORS[m.name] || "#888" }}>
                          {m.name}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div style={{ fontSize: 11, color: allDone ? "#22C55E" : t.textFaint }}>
                    {loggedCount}/{entry.sets.length}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {entry.sets.map((s, si) => {
                    const key = `${ei}_${si}`;
                    return (
                      <GymSetPill
                        key={si} set={s} idx={si} logged={logged[key]}
                        isNext={key === nextSetKey}
                        onLog={() => setModal({ exercise: entry, set: s, exIdx: ei, setIdx: si })}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Right: sticky dashboard panel */}
        <div style={{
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
        </div>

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
