import { useState, useMemo } from "react";
import { useTheme } from "../context/theme.js";
import { EXERCISES, getExDefault } from "../data/exercise-data.js";
import { MUSCLE_COLORS, summarizeSets } from "../utils/helpers.js";
import { getGapSuggestions } from "../utils/plan-engine.js";

/* ── Helpers to map between trainingSequence and weekTemplate ── */

function seqIdxToWtIdx(wt, seqIdx) {
  let count = 0;
  for (let i = 0; i < wt.length; i++) {
    if (!wt[i].isRest) { if (count === seqIdx) return i; count++; }
  }
  return -1;
}

export default function StepExercises({ plan, onChange }) {
  const t = useTheme();
  const wt = plan.weekTemplate || [];
  const seq = plan.trainingSequence || wt.filter(d => !d.isRest);

  const [selectedSeqIdx, setSelectedSeqIdx] = useState(0);
  const [search, setSearch] = useState("");
  const [filterMuscle, setFilterMuscle] = useState("all");
  const [dragIdx, setDragIdx] = useState(null);
  const [expandedIdx, setExpandedIdx] = useState(null);

  // Superset creation/editing state
  const [supersetMode, setSupersetMode] = useState(null); // null | "create" | "edit"
  const [supersetSelection, setSupersetSelection] = useState(new Set());
  const [editingSupersetGroup, setEditingSupersetGroup] = useState(null);

  // Resolve current selection
  const wtIdx = seqIdxToWtIdx(wt, selectedSeqIdx);
  const currentDay = wtIdx >= 0 ? wt[wtIdx] : null;
  const isTrainingDay = currentDay && !currentDay.isRest;

  // Update both weekTemplate and trainingSequence together
  const updateDay = (seqIdx, fn) => {
    const wi = seqIdxToWtIdx(wt, seqIdx);
    if (wi < 0) return;
    const newWt = wt.map((d, i) => i === wi ? fn(d) : d);
    const newSeq = seq.map((d, i) => i === seqIdx ? fn(d) : d);
    onChange({ ...plan, weekTemplate: newWt, trainingSequence: newSeq });
  };

  const addExercise = (exId) => updateDay(selectedSeqIdx, d => d.exercises.some(e => e.id === exId) ? d : { ...d, exercises: [...d.exercises, getExDefault(exId)] });
  const removeExercise = (idx) => { if (expandedIdx === idx) setExpandedIdx(null); else if (expandedIdx > idx) setExpandedIdx(expandedIdx - 1); updateDay(selectedSeqIdx, d => ({ ...d, exercises: d.exercises.filter((_, i) => i !== idx) })); };
  const updateSetDetail = (ei, si, field, val) => updateDay(selectedSeqIdx, d => ({ ...d, exercises: d.exercises.map((e, i) => i !== ei ? e : { ...e, setDetails: e.setDetails.map((s, j) => j === si ? { ...s, [field]: Number(val) || 0 } : s) }) }));
  const addSet = (ei) => updateDay(selectedSeqIdx, d => ({ ...d, exercises: d.exercises.map((e, i) => { if (i !== ei) return e; const last = e.setDetails[e.setDetails.length - 1] || { reps: 10, weight: 0 }; return { ...e, setDetails: [...e.setDetails, { ...last }] }; }) }));
  const removeSet = (ei, si) => updateDay(selectedSeqIdx, d => ({ ...d, exercises: d.exercises.map((e, i) => { if (i !== ei) return e; const sd = e.setDetails.filter((_, j) => j !== si); return { ...e, setDetails: sd.length ? sd : [{ reps: 10, weight: 0 }] }; }) }));
  const reorderExercise = (from, to) => { if (from === to) return; setExpandedIdx(null); updateDay(selectedSeqIdx, d => { const a = [...d.exercises]; const [it] = a.splice(from, 1); a.splice(to, 0, it); return { ...d, exercises: a }; }); };
  const setSupersetStartSet = (ei, val) => updateDay(selectedSeqIdx, d => ({ ...d, exercises: d.exercises.map((e, i) => i !== ei ? e : { ...e, supersetStartSet: val }) }));

  // Create superset from selection
  const createSuperset = () => {
    updateDay(selectedSeqIdx, d => {
      const exs = d.exercises.map(e => ({ ...e }));
      const maxGroup = exs.reduce((mx, e) => Math.max(mx, e.supersetGroup || 0), 0);
      const newGroup = maxGroup + 1;
      supersetSelection.forEach(idx => { exs[idx].supersetGroup = newGroup; });
      return { ...d, exercises: exs };
    });
    setSupersetMode(null);
    setSupersetSelection(new Set());
  };

  // Remove one exercise from a superset group
  const removeSupersetExercise = (ei) => {
    const groupId = currentDay?.exercises[ei]?.supersetGroup;
    updateDay(selectedSeqIdx, d => {
      const exs = d.exercises.map(e => ({ ...e }));
      delete exs[ei].supersetGroup;
      delete exs[ei].supersetStartSet;
      const remaining = exs.filter(e => e.supersetGroup === groupId);
      if (remaining.length <= 1) {
        remaining.forEach(e => { delete e.supersetGroup; delete e.supersetStartSet; });
        setEditingSupersetGroup(null);
        setSupersetMode(null);
      }
      return { ...d, exercises: exs };
    });
  };

  // Delete entire superset group
  const deleteSuperset = (groupId) => {
    updateDay(selectedSeqIdx, d => {
      const exs = d.exercises.map(e => ({ ...e }));
      exs.forEach(e => {
        if (e.supersetGroup === groupId) {
          delete e.supersetGroup;
          delete e.supersetStartSet;
        }
      });
      return { ...d, exercises: exs };
    });
    setEditingSupersetGroup(null);
    setSupersetMode(null);
  };

  // Toggle exercise selection for superset creation
  const toggleSelection = (ei) => {
    setSupersetSelection(prev => {
      const next = new Set(prev);
      if (next.has(ei)) next.delete(ei); else next.add(ei);
      return next;
    });
  };

  const suggestions = useMemo(() => getGapSuggestions(wt, 4), [wt]);
  const allMuscles = useMemo(() => { const ms = new Set(); Object.values(EXERCISES).forEach(ex => ex.muscles.filter(m => m.role === "direct").forEach(m => ms.add(m.name))); return Array.from(ms).sort(); }, []);
  const filtered = Object.entries(EXERCISES).filter(([, ex]) => {
    if (filterMuscle !== "all" && !ex.muscles.some(m => m.name === filterMuscle)) return false;
    if (search && !ex.name.toLowerCase().includes(search.toLowerCase()) && !ex.muscles.some(m => m.name.toLowerCase().includes(search.toLowerCase()))) return false;
    return true;
  });
  const currentExIds = isTrainingDay ? new Set(currentDay.exercises.map(e => e.id)) : new Set();
  const inputSt = { width: 52, padding: "4px 6px", borderRadius: 6, border: `1px solid ${t.borderLight}`, background: t.surface2, color: t.text, fontSize: 12, textAlign: "center", outline: "none" };

  // Get exercises in the editing superset group
  const editGroupExercises = editingSupersetGroup != null && currentDay
    ? currentDay.exercises.map((e, i) => ({ entry: e, idx: i })).filter(({ entry }) => entry.supersetGroup === editingSupersetGroup)
    : [];

  return (
    <div>
      <h2 style={{ fontSize: 22, fontWeight: 800, marginBottom: 4 }}>Build Your Workouts</h2>
      <p style={{ fontSize: 13, color: t.textDim, marginBottom: 20 }}>Select a training day, then add or reorder exercises.</p>

      {/* ── Day selector — all training sessions flat ── */}
      <div style={{ display: "flex", gap: 6, marginBottom: 20, flexWrap: "wrap" }}>
        {seq.map((day, seqIdx) => {
          const sel = selectedSeqIdx === seqIdx;
          return (
            <button key={seqIdx} onClick={() => { setSelectedSeqIdx(seqIdx); setExpandedIdx(null); setSupersetMode(null); }} style={{ padding: "8px 16px", borderRadius: 10, fontSize: 12, fontWeight: 600, cursor: "pointer", border: `1px solid ${sel ? "#3B82F6" : t.borderLight}`, background: sel ? "rgba(59,130,246,0.1)" : "transparent", color: sel ? "#3B82F6" : t.textMuted }}>
              {day.label}{day.exercises.length > 0 ? ` (${day.exercises.length})` : ""}
            </button>
          );
        })}
      </div>

      {isTrainingDay && (
        <div style={{ display: "grid", gridTemplateColumns: "1.2fr 0.8fr", gap: 20 }}>
          {/* ── LEFT: Current day's exercises ── */}
          <div style={{ background: t.surface, borderRadius: 12, padding: 20, boxShadow: t.shadow }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
              <div>
                <div style={{ fontSize: 16, fontWeight: 700, color: t.text }}>{currentDay.label}</div>
                <div style={{ fontSize: 11, color: t.textDim, marginTop: 2 }}>{currentDay.exercises.length} exercises</div>
              </div>
            </div>

            {!currentDay.exercises.length && (
              <div style={{ border: `1px dashed ${t.borderLight}`, borderRadius: 12, padding: 40, textAlign: "center", fontSize: 13, color: t.textDim }}>
                No exercises yet. Add from the browser or try a suggestion.
              </div>
            )}

            {/* ── Edit Superset Panel ── */}
            {supersetMode === "edit" && editingSupersetGroup != null && editGroupExercises.length > 0 && (
              <div style={{ background: "rgba(139,92,246,0.04)", border: "1px solid rgba(139,92,246,0.2)", borderRadius: 12, padding: 16, marginBottom: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ fontSize: 9, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", padding: "3px 8px", borderRadius: 6, background: "rgba(139,92,246,0.12)", color: "#8B5CF6" }}>Edit Superset</span>
                  </div>
                  <button onClick={() => { setSupersetMode(null); setEditingSupersetGroup(null); }} style={{ background: "transparent", border: `1px solid ${t.borderLight}`, borderRadius: 8, padding: "4px 12px", cursor: "pointer", fontSize: 10, fontWeight: 600, color: t.textDim }}>Done</button>
                </div>

                {editGroupExercises.map(({ entry, idx: ei }, gi) => {
                  const ex = EXERCISES[entry.id];
                  if (!ex) return null;
                  const letter = String.fromCharCode(65 + gi);
                  return (
                    <div key={ei} style={{ background: t.surface, border: `1px solid ${t.border}`, borderRadius: 10, padding: 14, marginBottom: 8 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                        <span style={{ width: 20, height: 20, borderRadius: 6, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(139,92,246,0.12)", color: "#8B5CF6", fontSize: 11, fontWeight: 800, flexShrink: 0 }}>{letter}</span>
                        <span style={{ fontSize: 13, fontWeight: 600, color: t.text, flex: 1 }}>{ex.name}</span>
                        <button onClick={() => removeSupersetExercise(ei)} style={{ background: "none", border: "none", color: "#EF4444", cursor: "pointer", fontSize: 10, fontWeight: 600 }}>Remove</button>
                      </div>
                      {/* Set editor */}
                      <div style={{ paddingLeft: 28 }}>
                        <div style={{ display: "flex", gap: 6, marginBottom: 6 }}>
                          <span style={{ width: 40, fontSize: 10, color: t.textDim }}>SET</span>
                          <span style={{ width: 52, fontSize: 10, color: t.textDim, textAlign: "center" }}>REPS</span>
                          <span style={{ width: 64, fontSize: 10, color: t.textDim, textAlign: "center" }}>WEIGHT</span>
                        </div>
                        {entry.setDetails.map((set, si) => (
                          <div key={si} style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
                            <span style={{ width: 40, fontSize: 11, color: t.textDim }}>#{si + 1}</span>
                            <input type="number" value={set.reps} min={1} max={30} onChange={e => updateSetDetail(ei, si, "reps", e.target.value)} style={inputSt} />
                            <input type="number" value={set.weight} min={0} max={999} onChange={e => updateSetDetail(ei, si, "weight", e.target.value)} style={{ ...inputSt, width: 64 }} />
                            <span style={{ fontSize: 9, color: t.textFaint }}>lbs</span>
                            {entry.setDetails.length > 1 && <button onClick={() => removeSet(ei, si)} style={{ background: "none", border: "none", color: t.textDim, cursor: "pointer", fontSize: 11 }}>{"\u2715"}</button>}
                          </div>
                        ))}
                        <button onClick={() => addSet(ei)} style={{ marginTop: 6, fontSize: 11, padding: "5px 14px", borderRadius: 8, background: "transparent", border: `1px dashed ${t.borderLight}`, color: "#3B82F6", cursor: "pointer" }}>+ Add Set</button>
                        {/* Superset start set */}
                        <div style={{ marginTop: 8, display: "flex", alignItems: "center", gap: 8 }}>
                          <span style={{ fontSize: 10, color: t.textDim }}>Start supersetting from set</span>
                          <select
                            value={entry.supersetStartSet || 1}
                            onChange={e => setSupersetStartSet(ei, Number(e.target.value))}
                            style={{ padding: "3px 6px", borderRadius: 6, border: `1px solid ${t.borderLight}`, background: t.surface2, color: t.text, fontSize: 11 }}
                          >
                            {entry.setDetails.map((_, si) => (
                              <option key={si} value={si + 1}>Set {si + 1}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  );
                })}

                <button onClick={() => deleteSuperset(editingSupersetGroup)} style={{ marginTop: 4, fontSize: 10, fontWeight: 600, padding: "5px 14px", borderRadius: 8, background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.2)", color: "#EF4444", cursor: "pointer" }}>Delete Superset</button>
              </div>
            )}

            {/* ── Exercise list ── */}
            {currentDay.exercises.map((entry, ei) => {
              const ex = EXERCISES[entry.id]; if (!ex) return null;
              const isExp = expandedIdx === ei;
              const sm = summarizeSets(entry);
              const isInCreateMode = supersetMode === "create";
              const isSelected = supersetSelection.has(ei);
              const hasGroup = entry.supersetGroup != null;
              const isFirstInGroup = hasGroup && (ei === 0 || currentDay.exercises[ei - 1]?.supersetGroup !== entry.supersetGroup);
              const canSelect = isInCreateMode && !hasGroup;

              return (
                <div key={`${entry.id}-${ei}`} style={{ marginBottom: 6 }}>
                  {/* Superset badge + Edit button */}
                  {isFirstInGroup && supersetMode !== "edit" && (
                    <div style={{ marginBottom: 4, display: "flex", alignItems: "center", gap: 8 }}>
                      <span style={{ fontSize: 9, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", padding: "3px 8px", borderRadius: 6, background: "rgba(139,92,246,0.12)", color: "#8B5CF6" }}>Superset</span>
                      <button onClick={() => { setSupersetMode("edit"); setEditingSupersetGroup(entry.supersetGroup); setExpandedIdx(null); }} style={{ background: "transparent", border: `1px solid rgba(139,92,246,0.25)`, borderRadius: 6, padding: "2px 8px", cursor: "pointer", fontSize: 9, fontWeight: 600, color: "#8B5CF6" }}>Edit</button>
                    </div>
                  )}
                  {/* Exercise header row */}
                  <div
                    draggable={!isInCreateMode}
                    onDragStart={() => !isInCreateMode && setDragIdx(ei)}
                    onDragOver={e => !isInCreateMode && e.preventDefault()}
                    onDrop={() => { if (!isInCreateMode) { reorderExercise(dragIdx, ei); setDragIdx(null); } }}
                    onDragEnd={() => setDragIdx(null)}
                    onClick={() => isInCreateMode && canSelect && toggleSelection(ei)}
                    style={{
                      background: isSelected ? "rgba(139,92,246,0.06)" : isExp ? t.surface2 : t.surface3,
                      border: `1px solid ${isSelected ? "#8B5CF6" : dragIdx === ei ? "#3B82F6" : isExp ? t.borderLight : t.border}`,
                      borderRadius: isExp ? "12px 12px 0 0" : 12,
                      padding: "12px 14px",
                      display: "flex", alignItems: "center", gap: 10,
                      opacity: (isInCreateMode && hasGroup) ? 0.4 : dragIdx === ei ? 0.4 : 1,
                      cursor: isInCreateMode ? (canSelect ? "pointer" : "not-allowed") : "pointer",
                    }}
                  >
                    {/* Left element: checkbox in create mode, drag handle normally */}
                    {isInCreateMode ? (
                      <div style={{
                        width: 18, height: 18, borderRadius: 9,
                        border: `2px solid ${isSelected ? "#8B5CF6" : t.borderLight}`,
                        background: isSelected ? "#8B5CF6" : "transparent",
                        display: "flex", alignItems: "center", justifyContent: "center",
                        flexShrink: 0, transition: "all 0.15s",
                      }}>
                        {isSelected && <span style={{ color: "#fff", fontSize: 10, fontWeight: 800 }}>{"\u2713"}</span>}
                      </div>
                    ) : (
                      <div style={{ cursor: "grab", color: t.textDim, fontSize: 14, width: 18, textAlign: "center", flexShrink: 0 }} onClick={e => e.stopPropagation()}>{"\u2630"}</div>
                    )}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: t.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{ex.name}</div>
                      <div style={{ display: "flex", gap: 4, marginTop: 4, flexWrap: "wrap" }}>
                        {ex.muscles.filter(m => m.role === "direct").map(m => (
                          <span key={m.name} style={{ fontSize: 9, padding: "1px 6px", borderRadius: 6, background: `${MUSCLE_COLORS[m.name] || '#666'}18`, color: MUSCLE_COLORS[m.name] || '#888' }}>{m.name}</span>
                        ))}
                      </div>
                    </div>
                    <div style={{ textAlign: "right", flexShrink: 0, marginRight: 4 }}>
                      <div style={{ fontSize: 11, color: "#3B82F6", fontWeight: 600 }}>{sm.count} sets</div>
                      <div style={{ fontSize: 10, color: t.textMuted }}>{sm.repsRange} reps</div>
                    </div>
                    {!isInCreateMode && (
                      <>
                        <button onClick={(e) => { e.stopPropagation(); setExpandedIdx(isExp ? null : ei); }} style={{ background: isExp ? "rgba(59,130,246,0.1)" : "transparent", border: `1px solid ${isExp ? "#3B82F640" : t.borderLight}`, borderRadius: 8, padding: "4px 10px", cursor: "pointer", fontSize: 10, fontWeight: 600, color: isExp ? "#3B82F6" : t.textDim, whiteSpace: "nowrap" }}>
                          {isExp ? "Close" : "Edit Sets"}
                        </button>
                        <button onClick={e => { e.stopPropagation(); removeExercise(ei); }} style={{ background: "none", border: "none", color: "#EF4444", cursor: "pointer", fontSize: 14, padding: "2px 4px", flexShrink: 0 }}>{"\u2715"}</button>
                      </>
                    )}
                  </div>

                  {/* Expanded set editor */}
                  {isExp && !isInCreateMode && (
                    <div style={{ background: t.surface2, border: `1px solid ${t.borderLight}`, borderTop: "none", borderRadius: "0 0 12px 12px", padding: "14px 16px" }}>
                      <div style={{ display: "flex", gap: 6, marginBottom: 8, paddingLeft: 28 }}>
                        <span style={{ width: 40, fontSize: 10, color: t.textDim }}>SET</span>
                        <span style={{ width: 52, fontSize: 10, color: t.textDim, textAlign: "center" }}>REPS</span>
                        <span style={{ width: 64, fontSize: 10, color: t.textDim, textAlign: "center" }}>WEIGHT</span>
                      </div>
                      {entry.setDetails.map((set, si) => (
                        <div key={si} style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4, paddingLeft: 28 }}>
                          <span style={{ width: 40, fontSize: 11, color: t.textDim }}>#{si + 1}</span>
                          <input type="number" value={set.reps} min={1} max={30} onChange={e => updateSetDetail(ei, si, "reps", e.target.value)} style={inputSt} />
                          <input type="number" value={set.weight} min={0} max={999} onChange={e => updateSetDetail(ei, si, "weight", e.target.value)} style={{ ...inputSt, width: 64 }} />
                          <span style={{ fontSize: 9, color: t.textFaint }}>lbs</span>
                          {entry.setDetails.length > 1 && <button onClick={() => removeSet(ei, si)} style={{ background: "none", border: "none", color: t.textDim, cursor: "pointer", fontSize: 11 }}>{"\u2715"}</button>}
                        </div>
                      ))}
                      <button onClick={() => addSet(ei)} style={{ marginTop: 8, marginLeft: 28, fontSize: 11, padding: "5px 14px", borderRadius: 8, background: "transparent", border: `1px dashed ${t.borderLight}`, color: "#3B82F6", cursor: "pointer" }}>+ Add Set</button>
                      {entry.supersetGroup != null && (
                        <div style={{ marginTop: 8, marginLeft: 28, display: "flex", alignItems: "center", gap: 8 }}>
                          <span style={{ fontSize: 10, color: t.textDim }}>Start supersetting from set</span>
                          <select
                            value={entry.supersetStartSet || 1}
                            onChange={e => setSupersetStartSet(ei, Number(e.target.value))}
                            style={{ padding: "3px 6px", borderRadius: 6, border: `1px solid ${t.borderLight}`, background: t.surface2, color: t.text, fontSize: 11 }}
                          >
                            {entry.setDetails.map((_, si) => (
                              <option key={si} value={si + 1}>Set {si + 1}</option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {/* Create Superset action bar */}
            {supersetMode === "create" && (
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 14px", marginTop: 8, background: "rgba(139,92,246,0.04)", border: "1px solid rgba(139,92,246,0.2)", borderRadius: 10 }}>
                <span style={{ fontSize: 11, color: "#8B5CF6", fontWeight: 600 }}>{supersetSelection.size} selected</span>
                <div style={{ display: "flex", gap: 8 }}>
                  <button onClick={() => { setSupersetMode(null); setSupersetSelection(new Set()); }} style={{ background: "transparent", border: `1px solid ${t.borderLight}`, borderRadius: 8, padding: "5px 14px", cursor: "pointer", fontSize: 10, fontWeight: 600, color: t.textDim }}>Cancel</button>
                  <button onClick={createSuperset} disabled={supersetSelection.size < 2} style={{ background: supersetSelection.size >= 2 ? "#8B5CF6" : t.surface2, border: "none", borderRadius: 8, padding: "5px 14px", cursor: supersetSelection.size >= 2 ? "pointer" : "not-allowed", fontSize: 10, fontWeight: 600, color: supersetSelection.size >= 2 ? "#fff" : t.textDim }}>Create Superset ({supersetSelection.size})</button>
                </div>
              </div>
            )}

            {/* Create Superset button (when not in any mode) */}
            {supersetMode == null && currentDay.exercises.length >= 2 && (
              <button onClick={() => { setSupersetMode("create"); setSupersetSelection(new Set()); setExpandedIdx(null); }} style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, width: "100%", padding: "8px 0", marginTop: 8, background: "transparent", border: `1px dashed rgba(139,92,246,0.3)`, borderRadius: 10, cursor: "pointer", fontSize: 11, fontWeight: 600, color: "#8B5CF6" }}>
                + Create Superset
              </button>
            )}

            {/* Gap suggestions inside the exercise list */}
            {suggestions.length > 0 && (
              <div style={{ marginTop: 16, paddingTop: 16, borderTop: `1px solid ${t.border}` }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: t.textMuted, marginBottom: 8 }}><span style={{ color: "#F59E0B" }}>{"\u26A1"}</span> Suggested to fill gaps</div>
                {suggestions.map(s => (
                  <button key={s.id} onClick={() => addExercise(s.id)} style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", background: "rgba(245,158,11,0.04)", border: "1px dashed rgba(245,158,11,0.25)", borderRadius: 10, padding: 10, marginBottom: 4, cursor: "pointer", textAlign: "left" }}>
                    <span style={{ fontSize: 14, color: "#22C55E" }}>+</span>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: t.text }}>{s.name}</div>
                      <div style={{ fontSize: 10, color: t.textDim }}>Targets: {s.directMuscles.join(", ")}</div>
                    </div>
                    {s.isNew && <span style={{ fontSize: 8, padding: "1px 5px", borderRadius: 4, background: "rgba(34,197,94,0.1)", color: "#22C55E" }}>NEW</span>}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* ── RIGHT: Exercise browser ── */}
          <div>
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search exercises..." style={{ width: "100%", padding: "10px 14px", borderRadius: 10, border: `1px solid ${t.borderLight}`, background: t.surface, color: t.text, fontSize: 13, outline: "none", marginBottom: 10 }} />

            {/* Muscle group filter */}
            <div style={{ display: "flex", gap: 4, marginBottom: 12, flexWrap: "wrap" }}>
              <button onClick={() => setFilterMuscle("all")} style={{ padding: "5px 10px", borderRadius: 8, fontSize: 10, fontWeight: 600, cursor: "pointer", border: `1px solid ${filterMuscle === "all" ? "#3B82F640" : t.borderLight}`, background: filterMuscle === "all" ? "rgba(59,130,246,0.08)" : "transparent", color: filterMuscle === "all" ? "#3B82F6" : t.textDim }}>All Muscles</button>
              {allMuscles.map(m => (
                <button key={m} onClick={() => setFilterMuscle(filterMuscle === m ? "all" : m)} style={{ padding: "5px 10px", borderRadius: 8, fontSize: 10, fontWeight: 600, cursor: "pointer", border: `1px solid ${filterMuscle === m ? (MUSCLE_COLORS[m] || "#3B82F6") + "40" : t.borderLight}`, background: filterMuscle === m ? `${MUSCLE_COLORS[m] || "#3B82F6"}10` : "transparent", color: filterMuscle === m ? (MUSCLE_COLORS[m] || "#3B82F6") : t.textDim }}>
                  {m}
                </button>
              ))}
            </div>

            {/* Exercise list */}
            <div style={{ maxHeight: 520, overflowY: "auto", borderRadius: 12, border: `1px solid ${t.border}` }}>
              {filtered.map(([id, ex]) => {
                const inDay = currentExIds.has(id);
                return (
                  <button key={id} onClick={() => !inDay && addExercise(id)} disabled={inDay} style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", padding: "10px 14px", background: inDay ? t.surface2 : "transparent", border: "none", borderBottom: `1px solid ${t.border}`, cursor: inDay ? "default" : "pointer", textAlign: "left", opacity: inDay ? 0.5 : 1 }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: t.text }}>{ex.name}</div>
                      <div style={{ fontSize: 10, color: t.textDim }}>{ex.muscles.filter(m => m.role === "direct").map(m => m.name).join(", ")}</div>
                    </div>
                    {inDay ? <span style={{ fontSize: 10, color: t.textDim }}>Added</span> : <span style={{ fontSize: 14, color: "#22C55E" }}>+</span>}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
