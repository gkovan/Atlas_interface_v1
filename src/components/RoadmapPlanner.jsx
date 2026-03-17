import { useState, useEffect, useRef, useCallback } from "react";
import { useTheme } from "../context/theme.js";
import defaultData from "../../ROADMAP.json";

const STORAGE_KEY = "atlas_roadmap";
const STATUSES = ["not_started", "in_progress", "done", "blocked"];
const STATUS_LABELS = { not_started: "Not Started", in_progress: "In Progress", done: "Done", blocked: "Blocked" };
const STATUS_ICONS = { not_started: "", in_progress: "◐", done: "✓", blocked: "✕" };
const PRIORITIES = ["critical", "high", "medium", "low"];

function loadRoadmap() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return JSON.parse(JSON.stringify(defaultData));
}

function saveRoadmap(data) {
  data.lastUpdated = new Date().toISOString().split("T")[0];
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function genId() {
  return "f" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function priorityColor(priority, t) {
  const map = { critical: "#EF4444", high: "#F59E0B", medium: "#6366F1", low: "#71717A" };
  return map[priority] || t.textMuted;
}

/* ── Main Component ─────────────────────────────────────────── */
export default function RoadmapPlanner({ onBack }) {
  const t = useTheme();
  const [data, setData] = useState(loadRoadmap);
  const [view, setView] = useState("vertical");
  const [filter, setFilter] = useState("all");
  const [editingFeature, setEditingFeature] = useState(null);
  const [editingPhase, setEditingPhase] = useState(null);
  const [showSettings, setShowSettings] = useState(false);
  const [dragItem, setDragItem] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [showExport, setShowExport] = useState(false);

  // Auto-save
  useEffect(() => { saveRoadmap(data); }, [data]);

  const update = useCallback((fn) => {
    setData(prev => {
      const next = JSON.parse(JSON.stringify(prev));
      fn(next);
      return next;
    });
  }, []);

  // ── Stats ──
  const features = data.features;
  const stats = {
    total: features.length,
    done: features.filter(f => f.status === "done").length,
    in_progress: features.filter(f => f.status === "in_progress").length,
    blocked: features.filter(f => f.status === "blocked").length,
  };

  // ── Filtered features ──
  const filtered = features.filter(f => {
    if (filter !== "all" && f.status !== filter) return false;
    if (searchQuery && !f.name.toLowerCase().includes(searchQuery.toLowerCase()) && !f.description.toLowerCase().includes(searchQuery.toLowerCase())) return false;
    return true;
  });

  const phaseFeatures = (phaseId) => filtered.filter(f => f.phase === phaseId);

  // ── Status cycle ──
  const cycleStatus = (id) => {
    update(d => {
      const f = d.features.find(x => x.id === id);
      if (f) {
        const idx = STATUSES.indexOf(f.status);
        f.status = STATUSES[(idx + 1) % STATUSES.length];
      }
    });
  };

  // ── Add feature ──
  const addFeature = (phaseId) => {
    const newFeature = { id: genId(), phase: phaseId, name: "New feature", description: "", status: "not_started", priority: "medium", notes: "" };
    update(d => d.features.push(newFeature));
    setEditingFeature(newFeature.id);
  };

  // ── Delete feature ──
  const deleteFeature = (id) => {
    update(d => { d.features = d.features.filter(f => f.id !== id); });
    if (editingFeature === id) setEditingFeature(null);
  };

  // ── Move feature to phase ──
  const moveFeature = (id, phaseId) => {
    update(d => {
      const f = d.features.find(x => x.id === id);
      if (f) f.phase = phaseId;
    });
  };

  // ── Drag and drop ──
  const handleDragStart = (e, featureId) => {
    setDragItem(featureId);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  };

  const handleDrop = (e, phaseId) => {
    e.preventDefault();
    if (dragItem) {
      moveFeature(dragItem, phaseId);
      setDragItem(null);
    }
  };

  // ── Add phase ──
  const addPhase = () => {
    const id = "phase-" + Date.now().toString(36);
    update(d => {
      const insertIdx = d.phases.length - 1; // before backlog
      d.phases.splice(insertIdx, 0, { id, name: "New Phase", question: "What does this phase answer?", color: "#6366F1" });
    });
    setEditingPhase(id);
  };

  // ── Delete phase ──
  const deletePhase = (id) => {
    if (id === "backlog") return;
    update(d => {
      // Move features to backlog
      d.features.forEach(f => { if (f.phase === id) f.phase = "backlog"; });
      d.phases = d.phases.filter(p => p.id !== id);
    });
    if (editingPhase === id) setEditingPhase(null);
  };

  // ── Reset to defaults ──
  const resetToDefaults = () => {
    const fresh = JSON.parse(JSON.stringify(defaultData));
    setData(fresh);
    setShowSettings(false);
  };

  // ── Export JSON ──
  const exportJSON = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "ROADMAP.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  // ── Import JSON ──
  const importJSON = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const imported = JSON.parse(ev.target.result);
        if (imported.phases && imported.features) {
          setData(imported);
        }
      } catch {}
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  // ── Styles ──
  const s = {
    page: { minHeight: "100vh", background: t.bg, color: t.text, fontFamily: t.font.body, padding: "24px 16px", maxWidth: 1200, margin: "0 auto" },
    header: { display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 24, flexWrap: "wrap", gap: 12 },
    title: { fontSize: 28, fontWeight: 700, letterSpacing: -0.5 },
    subtitle: { fontSize: 12, color: t.textMuted, marginTop: 2 },
    statsBar: { display: "flex", alignItems: "center", gap: 16, padding: "12px 16px", background: t.surface, borderRadius: 12, border: `1px solid ${t.border}`, marginBottom: 16, flexWrap: "wrap" },
    stat: { fontSize: 13, color: t.textMuted },
    statNum: { fontWeight: 700, color: t.text, fontSize: 16, marginRight: 4 },
    filterBar: { display: "flex", gap: 6, flexWrap: "wrap" },
    filterBtn: (active) => ({ padding: "6px 14px", borderRadius: 8, border: `1px solid ${active ? t.text : t.border}`, background: active ? t.text : "transparent", color: active ? t.bg : t.textMuted, fontSize: 12, fontWeight: 500, cursor: "pointer", transition: "all 0.15s" }),
    searchInput: { padding: "8px 12px", borderRadius: 8, border: `1px solid ${t.border}`, background: t.surface, color: t.text, fontSize: 13, outline: "none", width: 200 },
    phaseHeader: (color) => ({ display: "flex", alignItems: "center", gap: 12, padding: "16px 0 8px", cursor: "pointer", userSelect: "none" }),
    phaseBar: (color) => ({ width: 4, height: 24, borderRadius: 2, background: color, flexShrink: 0 }),
    phaseName: { fontSize: 16, fontWeight: 600 },
    phaseQ: { fontSize: 12, color: t.textMuted },
    phaseProgress: { fontSize: 12, color: t.textMuted, marginLeft: "auto" },
    card: { display: "flex", alignItems: "flex-start", gap: 10, padding: "12px 14px", background: t.surface, borderRadius: 10, border: `1px solid ${t.border}`, marginBottom: 6, cursor: "grab", transition: "border-color 0.15s" },
    cardName: { fontSize: 14, fontWeight: 500, flex: 1 },
    cardDesc: { fontSize: 12, color: t.textMuted, marginTop: 2 },
    priorityBadge: (priority) => ({ fontSize: 10, fontWeight: 600, padding: "2px 8px", borderRadius: 6, background: priorityColor(priority, t) + "20", color: priorityColor(priority, t), textTransform: "capitalize", whiteSpace: "nowrap" }),
    checkbox: (status) => {
      const colors = { not_started: t.border, in_progress: "#F59E0B", done: "#10B981", blocked: "#EF4444" };
      const bg = status === "done" ? "#10B981" : status === "blocked" ? "#EF4444" : status === "in_progress" ? "#F59E0B20" : "transparent";
      return { width: 20, height: 20, borderRadius: 6, border: `2px solid ${colors[status]}`, background: bg, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0, fontSize: 11, fontWeight: 700, color: status === "done" || status === "blocked" ? "#fff" : colors[status], transition: "all 0.15s", marginTop: 1 };
    },
    dragHandle: { cursor: "grab", color: t.textFaint, fontSize: 14, flexShrink: 0, marginTop: 2, userSelect: "none" },
    addBtn: { padding: "8px 0", fontSize: 12, color: t.textDim, cursor: "pointer", textAlign: "center", border: `1px dashed ${t.border}`, borderRadius: 8, marginTop: 4, marginBottom: 16 },
    iconBtn: { background: "transparent", border: "none", color: t.textMuted, cursor: "pointer", padding: 4, fontSize: 14, borderRadius: 4 },
    // Modal
    overlay: { position: "fixed", inset: 0, background: t.modalOverlay, zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 },
    modal: { background: t.surface, borderRadius: 16, border: `1px solid ${t.border}`, padding: 24, maxWidth: 520, width: "100%", maxHeight: "90vh", overflow: "auto" },
    modalTitle: { fontSize: 18, fontWeight: 600, marginBottom: 16 },
    inputLabel: { fontSize: 12, fontWeight: 500, color: t.textMuted, marginBottom: 4, display: "block" },
    input: { width: "100%", padding: "10px 12px", borderRadius: 8, border: `1px solid ${t.border}`, background: t.surface2, color: t.text, fontSize: 14, outline: "none", marginBottom: 12, boxSizing: "border-box" },
    textarea: { width: "100%", padding: "10px 12px", borderRadius: 8, border: `1px solid ${t.border}`, background: t.surface2, color: t.text, fontSize: 13, outline: "none", marginBottom: 12, minHeight: 60, resize: "vertical", boxSizing: "border-box", fontFamily: t.font.body },
    btnRow: { display: "flex", gap: 8, flexWrap: "wrap", marginTop: 4 },
    btn: (active, color) => ({ padding: "6px 14px", borderRadius: 8, border: `1px solid ${active ? (color || t.text) : t.border}`, background: active ? (color || t.text) : "transparent", color: active ? (color ? "#fff" : t.bg) : t.textMuted, fontSize: 12, fontWeight: 500, cursor: "pointer" }),
    // Horizontal / grid
    kanban: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(480px, 1fr))", gap: 20, paddingBottom: 16 },
    kanbanCol: { minWidth: 0 },
    kanbanHeader: (color) => ({ padding: "14px 16px", background: t.surface, borderRadius: "12px 12px 0 0", border: `1px solid ${t.border}`, borderBottom: `3px solid ${color}` }),
    kanbanBody: { background: t.surface2, borderRadius: "0 0 12px 12px", border: `1px solid ${t.border}`, borderTop: "none", padding: 10, minHeight: 60 },
  };

  /* ── Feature Card ──────────────────────────────────────────── */
  const FeatureCard = ({ feature }) => (
    <div
      style={s.card}
      draggable
      onDragStart={e => handleDragStart(e, feature.id)}
      onMouseEnter={e => e.currentTarget.style.borderColor = t.borderLight}
      onMouseLeave={e => e.currentTarget.style.borderColor = t.border}
    >
      <span style={s.dragHandle}>⠿</span>
      <div style={s.checkbox(feature.status)} onClick={() => cycleStatus(feature.id)}>
        {STATUS_ICONS[feature.status]}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={s.cardName}>{feature.name}</div>
        {feature.description && <div style={s.cardDesc}>{feature.description}</div>}
        {feature.notes && <div style={{ fontSize: 11, color: t.textDim, marginTop: 4, fontStyle: "italic" }}>{feature.notes}</div>}
      </div>
      <span style={s.priorityBadge(feature.priority)}>{feature.priority}</span>
      <button style={s.iconBtn} onClick={() => setEditingFeature(feature.id)} title="Edit">✎</button>
      <button style={{ ...s.iconBtn, color: t.textFaint }} onClick={() => deleteFeature(feature.id)} title="Delete">×</button>
    </div>
  );

  /* ── Phase Section (Vertical) ──────────────────────────────── */
  const [collapsed, setCollapsed] = useState({});
  const toggleCollapse = (id) => setCollapsed(prev => ({ ...prev, [id]: !prev[id] }));

  const PhaseSection = ({ phase }) => {
    const pf = phaseFeatures(phase.id);
    const total = data.features.filter(f => f.phase === phase.id).length;
    const done = data.features.filter(f => f.phase === phase.id && f.status === "done").length;
    const isCollapsed = collapsed[phase.id];

    return (
      <div
        onDragOver={handleDragOver}
        onDrop={e => handleDrop(e, phase.id)}
        style={{ marginBottom: 8 }}
      >
        <div style={s.phaseHeader(phase.color)} onClick={() => toggleCollapse(phase.id)}>
          <div style={s.phaseBar(phase.color)} />
          <div>
            <div style={s.phaseName}>{phase.name}</div>
            <div style={s.phaseQ}>{phase.question}</div>
          </div>
          <div style={s.phaseProgress}>
            <span style={{ display: "inline-block", width: 60, height: 4, borderRadius: 2, background: t.border, marginRight: 8, position: "relative", overflow: "hidden" }}>
              <span style={{ position: "absolute", left: 0, top: 0, height: "100%", width: total ? `${(done / total) * 100}%` : 0, background: phase.color, borderRadius: 2 }} />
            </span>
            {done}/{total}
          </div>
          <button style={s.iconBtn} onClick={(e) => { e.stopPropagation(); setEditingPhase(phase.id); }} title="Edit phase">✎</button>
          <span style={{ fontSize: 12, color: t.textMuted, transition: "transform 0.2s", transform: isCollapsed ? "rotate(-90deg)" : "rotate(0)" }}>▼</span>
        </div>
        {!isCollapsed && (
          <>
            {pf.map(f => <FeatureCard key={f.id} feature={f} />)}
            <div style={s.addBtn} onClick={() => addFeature(phase.id)}>+ add feature</div>
          </>
        )}
      </div>
    );
  };

  /* ── Kanban Column ─────────────────────────────────────────── */
  const KanbanColumn = ({ phase }) => {
    const pf = phaseFeatures(phase.id);
    const total = data.features.filter(f => f.phase === phase.id).length;
    const done = data.features.filter(f => f.phase === phase.id && f.status === "done").length;

    return (
      <div style={s.kanbanCol} onDragOver={handleDragOver} onDrop={e => handleDrop(e, phase.id)}>
        <div style={s.kanbanHeader(phase.color)}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ fontSize: 15, fontWeight: 600 }}>{phase.name}</span>
              <span style={{ fontSize: 12, color: t.textMuted, fontWeight: 400 }}>{phase.question}</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ display: "inline-block", width: 48, height: 4, borderRadius: 2, background: t.border, position: "relative", overflow: "hidden" }}>
                <span style={{ position: "absolute", left: 0, top: 0, height: "100%", width: total ? `${(done / total) * 100}%` : 0, background: phase.color, borderRadius: 2 }} />
              </span>
              <span style={{ fontSize: 12, color: t.textMuted, fontWeight: 500 }}>{done}/{total}</span>
              <button style={s.iconBtn} onClick={(e) => { e.stopPropagation(); setEditingPhase(phase.id); }} title="Edit phase">✎</button>
            </div>
          </div>
        </div>
        <div style={s.kanbanBody}>
          {pf.map(f => <FeatureCard key={f.id} feature={f} />)}
          <div style={s.addBtn} onClick={() => addFeature(phase.id)}>+ add feature</div>
        </div>
      </div>
    );
  };

  /* ── Edit Feature Modal ────────────────────────────────────── */
  const EditFeatureModal = () => {
    const feature = data.features.find(f => f.id === editingFeature);
    if (!feature) return null;

    const updateField = (field, value) => {
      update(d => {
        const f = d.features.find(x => x.id === editingFeature);
        if (f) f[field] = value;
      });
    };

    return (
      <div style={s.overlay} onClick={() => setEditingFeature(null)}>
        <div style={s.modal} onClick={e => e.stopPropagation()}>
          <div style={s.modalTitle}>Edit Feature</div>

          <label style={s.inputLabel}>Name</label>
          <input style={s.input} value={feature.name} onChange={e => updateField("name", e.target.value)} />

          <label style={s.inputLabel}>Description</label>
          <textarea style={s.textarea} value={feature.description} onChange={e => updateField("description", e.target.value)} />

          <label style={s.inputLabel}>Notes</label>
          <textarea style={{ ...s.textarea, minHeight: 40 }} value={feature.notes} onChange={e => updateField("notes", e.target.value)} />

          <label style={s.inputLabel}>Status</label>
          <div style={s.btnRow}>
            {STATUSES.map(st => (
              <button key={st} style={s.btn(feature.status === st)} onClick={() => updateField("status", st)}>
                {STATUS_LABELS[st]}
              </button>
            ))}
          </div>

          <label style={{ ...s.inputLabel, marginTop: 12 }}>Priority</label>
          <div style={s.btnRow}>
            {PRIORITIES.map(p => (
              <button key={p} style={s.btn(feature.priority === p, priorityColor(p, t))} onClick={() => updateField("priority", p)}>
                {p}
              </button>
            ))}
          </div>

          <label style={{ ...s.inputLabel, marginTop: 12 }}>Move to Phase</label>
          <div style={{ ...s.btnRow, flexWrap: "wrap" }}>
            {data.phases.map(ph => (
              <button key={ph.id} style={s.btn(feature.phase === ph.id, ph.color)} onClick={() => updateField("phase", ph.id)}>
                {ph.name.replace(/^Phase \d+: /, "")}
              </button>
            ))}
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 20 }}>
            <button style={{ ...s.btn(false), color: "#EF4444", borderColor: "#EF444440" }} onClick={() => { deleteFeature(editingFeature); setEditingFeature(null); }}>
              Delete Feature
            </button>
            <button style={s.btn(true)} onClick={() => setEditingFeature(null)}>Done</button>
          </div>
        </div>
      </div>
    );
  };

  /* ── Edit Phase Modal ──────────────────────────────────────── */
  const EditPhaseModal = () => {
    const phase = data.phases.find(p => p.id === editingPhase);
    if (!phase) return null;

    const updatePhaseField = (field, value) => {
      update(d => {
        const p = d.phases.find(x => x.id === editingPhase);
        if (p) p[field] = value;
      });
    };

    const phaseColors = ["#EF4444", "#F59E0B", "#10B981", "#6366F1", "#8B5CF6", "#EC4899", "#F97316", "#06B6D4", "#71717A"];

    return (
      <div style={s.overlay} onClick={() => setEditingPhase(null)}>
        <div style={s.modal} onClick={e => e.stopPropagation()}>
          <div style={s.modalTitle}>Edit Phase</div>

          <label style={s.inputLabel}>Phase Name</label>
          <input style={s.input} value={phase.name} onChange={e => updatePhaseField("name", e.target.value)} />

          <label style={s.inputLabel}>Business Question</label>
          <input style={s.input} value={phase.question} onChange={e => updatePhaseField("question", e.target.value)} />

          <label style={s.inputLabel}>Color</label>
          <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
            {phaseColors.map(c => (
              <div
                key={c}
                onClick={() => updatePhaseField("color", c)}
                style={{ width: 28, height: 28, borderRadius: 8, background: c, cursor: "pointer", border: phase.color === c ? "2px solid #fff" : "2px solid transparent", transition: "border 0.15s" }}
              />
            ))}
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 16 }}>
            {editingPhase !== "backlog" && (
              <button style={{ ...s.btn(false), color: "#EF4444", borderColor: "#EF444440" }} onClick={() => { deletePhase(editingPhase); setEditingPhase(null); }}>
                Delete Phase (moves features to Backlog)
              </button>
            )}
            <button style={s.btn(true)} onClick={() => setEditingPhase(null)}>Done</button>
          </div>
        </div>
      </div>
    );
  };

  /* ── Export Modal ──────────────────────────────────────────── */
  const ExportModal = () => (
    <div style={s.overlay} onClick={() => setShowExport(false)}>
      <div style={s.modal} onClick={e => e.stopPropagation()}>
        <div style={s.modalTitle}>Export / Import</div>
        <p style={{ fontSize: 13, color: t.textMuted, marginBottom: 16 }}>
          Export downloads a ROADMAP.json file you can commit to your repo. Claude Code can read this file directly.
        </p>
        <div style={{ display: "flex", gap: 8 }}>
          <button style={s.btn(true)} onClick={exportJSON}>Download ROADMAP.json</button>
          <label style={{ ...s.btn(false), display: "inline-flex", alignItems: "center", cursor: "pointer" }}>
            Import JSON
            <input type="file" accept=".json" onChange={importJSON} style={{ display: "none" }} />
          </label>
        </div>
        <div style={{ marginTop: 16, padding: 12, background: t.surface2, borderRadius: 8, fontSize: 12, color: t.textMuted, fontFamily: t.font.mono }}>
          Tip: After exporting, commit the file to your repo root:<br />
          <span style={{ color: t.text }}>cp ~/Downloads/ROADMAP.json ./ROADMAP.json && git add ROADMAP.json</span>
        </div>
        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 16 }}>
          <button style={s.btn(true)} onClick={() => setShowExport(false)}>Close</button>
        </div>
      </div>
    </div>
  );

  /* ── Settings Panel ────────────────────────────────────────── */
  const SettingsPanel = () => (
    <div style={s.overlay} onClick={() => setShowSettings(false)}>
      <div style={s.modal} onClick={e => e.stopPropagation()}>
        <div style={s.modalTitle}>Settings</div>

        <label style={s.inputLabel}>View Mode</label>
        <div style={{ ...s.btnRow, marginBottom: 16 }}>
          <button style={s.btn(view === "vertical")} onClick={() => setView("vertical")}>Vertical (Accordion)</button>
          <button style={s.btn(view === "horizontal")} onClick={() => setView("horizontal")}>Grid (2-Column)</button>
        </div>

        <label style={s.inputLabel}>Roadmap Title</label>
        <input style={s.input} value={data.title} onChange={e => update(d => { d.title = e.target.value; })} />

        <label style={s.inputLabel}>Actions</label>
        <div style={{ ...s.btnRow, marginBottom: 8 }}>
          <button style={{ ...s.btn(false), color: "#EF4444", borderColor: "#EF444440" }} onClick={resetToDefaults}>
            Reset to Defaults
          </button>
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 16 }}>
          <button style={s.btn(true)} onClick={() => setShowSettings(false)}>Close</button>
        </div>
      </div>
    </div>
  );

  /* ── Render ────────────────────────────────────────────────── */
  return (
    <div style={s.page}>
      {/* Header */}
      <div style={s.header}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {onBack && <button style={{ ...s.iconBtn, fontSize: 18 }} onClick={onBack}>←</button>}
          <div>
            <div style={s.title}>{data.title}</div>
            <div style={s.subtitle}>Click checkbox to cycle status · Drag to reorder · Auto-saves · Last updated: {data.lastUpdated}</div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <input
            style={s.searchInput}
            placeholder="Search features..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
          />
          <button style={{ ...s.btn(true), padding: "8px 16px" }} onClick={() => addFeature("backlog")}>+ Feature</button>
          <button style={s.iconBtn} onClick={() => setShowExport(true)} title="Export/Import">⇄</button>
          <button style={s.iconBtn} onClick={() => setShowSettings(true)} title="Settings">⚙</button>
        </div>
      </div>

      {/* Stats */}
      <div style={s.statsBar}>
        <span style={s.stat}><span style={s.statNum}>{stats.total}</span>Total</span>
        <span style={s.stat}><span style={{ ...s.statNum, color: "#10B981" }}>{stats.done}</span>Done</span>
        <span style={s.stat}><span style={{ ...s.statNum, color: "#F59E0B" }}>{stats.in_progress}</span>In Progress</span>
        <span style={s.stat}><span style={{ ...s.statNum, color: "#EF4444" }}>{stats.blocked}</span>Blocked</span>
        <div style={{ flex: 1 }} />
        <div style={s.filterBar}>
          {["all", "not_started", "in_progress", "done", "blocked"].map(f => (
            <button key={f} style={s.filterBtn(filter === f)} onClick={() => setFilter(f)}>
              {f === "all" ? "All" : STATUS_LABELS[f]}
            </button>
          ))}
        </div>
      </div>

      {/* Phase management bar */}
      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 12 }}>
        <button style={{ ...s.btn(false), fontSize: 12 }} onClick={addPhase}>+ Add Phase</button>
      </div>

      {/* Content */}
      {view === "vertical" ? (
        <div>
          {data.phases.map(phase => <PhaseSection key={phase.id} phase={phase} />)}
        </div>
      ) : (
        <div style={s.kanban}>
          {data.phases.map(phase => <KanbanColumn key={phase.id} phase={phase} />)}
        </div>
      )}

      {/* Modals */}
      {editingFeature && <EditFeatureModal />}
      {editingPhase && <EditPhaseModal />}
      {showSettings && <SettingsPanel />}
      {showExport && <ExportModal />}
    </div>
  );
}
