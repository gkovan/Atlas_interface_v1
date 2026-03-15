import { useState } from "react";
import { useTheme } from "../context/theme.js";
import { DAY_NAMES } from "../utils/helpers.js";
import { redistributeTrainingDays } from "../utils/plan-engine.js";

export default function StepSchedule({ plan, onChange }) {
  const t = useTheme();
  const wt = plan.weekTemplate || [];
  const [dragIdx, setDragIdx] = useState(null);

  const swapDays = (from, to) => {
    if (from === to) return;
    const u = [...wt];
    const tmp = u[from]; u[from] = u[to]; u[to] = tmp;
    const updated = { ...plan, weekTemplate: u };
    onChange({ ...updated, weekTemplate: redistributeTrainingDays(updated) });
  };

  const toggleRest = (idx) => {
    // Flip the rest flag at this position
    const toggled = wt.map((d, i) => {
      if (i !== idx) return d;
      return d.isRest
        ? { ...d, isRest: false, label: "Training", exercises: [] }
        : { ...d, isRest: true, label: "Rest", exercises: [], _saved: undefined };
    });

    // Build an updated plan, then redistribute training sequence
    const updated = { ...plan, weekTemplate: toggled };

    // For custom splits, grow trainingSequence when new training slots appear
    const isCustom = plan.splitKey === "custom";
    const newTrainCount = toggled.filter(d => !d.isRest).length;
    let seq = [...(plan.trainingSequence || [])];
    if (isCustom && newTrainCount > seq.length) {
      while (seq.length < newTrainCount) {
        const letter = String.fromCharCode(65 + seq.length);
        seq.push({ label: `Training ${letter}`, isRest: false, exercises: [] });
      }
      updated.trainingSequence = seq;
    }

    onChange({ ...updated, weekTemplate: redistributeTrainingDays(updated) });
  };

  return (
    <div>
      <h2 style={{ fontSize: 22, fontWeight: 800, marginBottom: 4 }}>Set Your Schedule</h2>
      <p style={{ fontSize: 13, color: t.textDim, marginBottom: 24 }}>Drag days to reorder. Toggle between training and rest. Training days keep their programmed order.</p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 10 }}>
        {wt.map((day, i) => {
          const isRest = day.isRest;
          return (
            <div key={i} draggable onDragStart={() => setDragIdx(i)} onDragOver={e => e.preventDefault()} onDrop={() => { swapDays(dragIdx, i); setDragIdx(null); }} onDragEnd={() => setDragIdx(null)} style={{ background: isRest ? t.surface2 : t.surface, border: `1px solid ${dragIdx === i ? "#3B82F6" : t.border}`, borderRadius: 12, padding: 20, textAlign: "center", minHeight: 160, opacity: dragIdx === i ? 0.5 : 1, cursor: "grab", transition: "all 0.15s" }}>
              <div style={{ fontSize: 10, color: t.textFaint, marginBottom: 4 }}>{DAY_NAMES[(i + 1) % 7]}</div>
              <div style={{ fontSize: 12, color: t.textDim, marginBottom: 6, letterSpacing: 2 }}>{"\u2630"}</div>
              {isRest ? <><div style={{ fontSize: 28, marginBottom: 4 }}>😴</div><div style={{ fontSize: 12, color: t.textFaint, marginBottom: 8 }}>Rest</div></> : <>
                <div style={{ fontSize: 13, fontWeight: 700, color: t.text, marginBottom: 4 }}>{day.label}</div>
                <div style={{ fontSize: 10, color: t.textDim }}>{day.exercises.length > 0 ? `${day.exercises.length} exercises` : "No exercises"}</div>
              </>}
              <button onClick={() => toggleRest(i)} style={{ marginTop: 10, fontSize: 10, padding: "4px 10px", borderRadius: 6, cursor: "pointer", background: "transparent", border: `1px solid ${t.borderLight}`, color: t.textDim }}>{isRest ? "Make Training" : "Make Rest"}</button>
            </div>
          );
        })}
      </div>

      {/* ── Planned Time Off ───────────────────────────────── */}
      {plan.startDate && <TimeOffSection plan={plan} onChange={onChange} t={t} />}
    </div>
  );
}

function TimeOffSection({ plan, onChange, t }) {
  const [adding, setAdding] = useState(false);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const ranges = plan.timeOffRanges || [];

  // Compute plan date boundaries
  const planStart = plan.startDate;
  const endDate = (() => {
    const d = new Date(plan.startDate);
    d.setDate(d.getDate() + (plan.weeks || 4) * 7 - 1);
    return d.toISOString().split("T")[0];
  })();

  const addRange = () => {
    if (!fromDate || !toDate || fromDate > toDate) return;
    const next = [...ranges, { from: fromDate, to: toDate }];
    onChange({ ...plan, timeOffRanges: next });
    setFromDate("");
    setToDate("");
    setAdding(false);
  };

  const removeRange = (idx) => {
    const next = ranges.filter((_, i) => i !== idx);
    onChange({ ...plan, timeOffRanges: next });
  };

  const fmtDate = (iso) => {
    const d = new Date(iso + "T00:00:00");
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  };

  // Count training days affected by a range
  const trainingDaysInRange = (from, to) => {
    const wt = plan.weekTemplate || [];
    const start = new Date(plan.startDate);
    let count = 0;
    const totalDays = (plan.weeks || 4) * 7;
    const f = new Date(from); f.setHours(0, 0, 0, 0);
    const t2 = new Date(to); t2.setHours(0, 0, 0, 0);
    for (let i = 0; i < totalDays; i++) {
      const cur = new Date(start);
      cur.setDate(start.getDate() + i);
      cur.setHours(0, 0, 0, 0);
      if (cur >= f && cur <= t2) {
        const dayOfWeek = i % 7;
        if (wt[dayOfWeek] && !wt[dayOfWeek].isRest) count++;
      }
    }
    return count;
  };

  return (
    <div style={{ marginTop: 32, paddingTop: 24, borderTop: `1px solid ${t.border}` }}>
      <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 4, color: t.text }}>Planned Time Off</h3>
      <p style={{ fontSize: 12, color: t.textDim, marginBottom: 16 }}>
        Mark dates when you won't be training. Workouts will shift forward automatically.
      </p>

      {ranges.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 16 }}>
          {ranges.map((r, i) => {
            const affected = trainingDaysInRange(r.from, r.to);
            return (
              <div key={i} style={{
                display: "flex", alignItems: "center", justifyContent: "space-between",
                padding: "10px 14px", borderRadius: 10,
                background: t.surface2, border: `1px solid ${t.border}`,
              }}>
                <div>
                  <span style={{ fontSize: 13, fontWeight: 600, color: t.text }}>
                    {fmtDate(r.from)} — {fmtDate(r.to)}
                  </span>
                  {affected > 0 && (
                    <span style={{ fontSize: 11, color: "#F59E0B", marginLeft: 8 }}>
                      {affected} training day{affected !== 1 ? "s" : ""} affected
                    </span>
                  )}
                </div>
                <button onClick={() => removeRange(i)} style={{
                  padding: "4px 10px", borderRadius: 6, border: `1px solid ${t.border}`,
                  background: "transparent", color: t.textMuted, fontSize: 11,
                  fontWeight: 600, cursor: "pointer",
                }}>Remove</button>
              </div>
            );
          })}
        </div>
      )}

      {adding ? (
        <div style={{
          padding: 16, borderRadius: 10, background: t.surface2,
          border: `1px solid ${t.border}`, display: "flex", flexDirection: "column", gap: 12,
        }}>
          <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
            <label style={{ fontSize: 12, color: t.textDim }}>
              From
              <input type="date" value={fromDate} min={planStart} max={endDate}
                onChange={e => { setFromDate(e.target.value); if (toDate && e.target.value > toDate) setToDate(e.target.value); }}
                style={{ marginLeft: 6, padding: "6px 10px", borderRadius: 8, border: `1px solid ${t.border}`, background: t.surface, color: t.text, fontSize: 12 }} />
            </label>
            <label style={{ fontSize: 12, color: t.textDim }}>
              To
              <input type="date" value={toDate} min={fromDate || planStart} max={endDate}
                onChange={e => setToDate(e.target.value)}
                style={{ marginLeft: 6, padding: "6px 10px", borderRadius: 8, border: `1px solid ${t.border}`, background: t.surface, color: t.text, fontSize: 12 }} />
            </label>
          </div>
          {fromDate && toDate && (
            <div style={{ fontSize: 11, color: "#F59E0B" }}>
              {trainingDaysInRange(fromDate, toDate)} training day{trainingDaysInRange(fromDate, toDate) !== 1 ? "s" : ""} will be shifted forward
            </div>
          )}
          <div style={{ display: "flex", gap: 8 }}>
            <button onClick={() => setAdding(false)} style={{
              padding: "8px 16px", borderRadius: 8, border: `1px solid ${t.border}`,
              background: "transparent", color: t.textMuted, fontSize: 12, fontWeight: 600, cursor: "pointer",
            }}>Cancel</button>
            <button onClick={addRange} disabled={!fromDate || !toDate} style={{
              padding: "8px 16px", borderRadius: 8, border: "none",
              background: fromDate && toDate ? t.ctaBg : t.surface2,
              color: fromDate && toDate ? t.ctaText : t.textDim,
              fontSize: 12, fontWeight: 700, cursor: fromDate && toDate ? "pointer" : "default",
            }}>Add Time Off</button>
          </div>
        </div>
      ) : (
        <button onClick={() => setAdding(true)} style={{
          padding: "10px 20px", borderRadius: 10, border: `1px dashed ${t.border}`,
          background: "transparent", color: t.textDim, fontSize: 12,
          fontWeight: 600, cursor: "pointer", width: "100%",
        }}>+ Add Time Off</button>
      )}
    </div>
  );
}
