import { useState, useMemo } from "react";
import { useTheme } from "../context/theme.js";
import { loadProfile, saveProfile, DEFAULT_PROFILE } from "../utils/storage.js";
import {
  EQUIPMENT_OPTIONS, INJURY_OPTIONS, FOCUS_MUSCLES,
  GOAL_OPTIONS, EXPERIENCE_OPTIONS, SESSION_DURATIONS,
} from "./Onboarding.jsx";
import { getPersonalizedConfig, getModifierDescriptions, getMusclesByTier } from "../utils/personalization-engine.js";

/* ── Shared Styles ──────────────────────────────────────────── */

function inputStyle(t) {
  return {
    width: "100%",
    padding: "12px 16px",
    borderRadius: 14,
    border: `1px solid ${t.border}`,
    background: t.surface,
    color: t.text,
    fontSize: 14,
    outline: "none",
  };
}

function chipStyle(t, selected) {
  return {
    padding: "8px 16px",
    borderRadius: 9999,
    border: `1.5px solid ${selected ? t.colors.primary : t.border}`,
    background: selected ? t.alpha.primary._8 : t.surface,
    cursor: "pointer",
    fontSize: 11,
    fontWeight: selected ? 600 : 400,
    color: selected ? t.colors.primary : t.textMuted,
    transition: "all 0.2s ease",
  };
}

function cardStyle(t, selected) {
  return {
    padding: "12px 16px",
    borderRadius: 14,
    border: `1.5px solid ${selected ? t.colors.primary : t.border}`,
    background: selected ? t.alpha.primary._6 : t.surface,
    cursor: "pointer",
    fontSize: 12,
    fontWeight: selected ? 600 : 400,
    color: selected ? t.colors.primary : t.text,
    textAlign: "left",
    transition: "all 0.2s ease",
  };
}

/* ── Profile Page ────────────────────────────────────────────── */

export default function ProfilePage({ onBack }) {
  const t = useTheme();
  const [profile, setProfile] = useState(() => loadProfile());
  const [saved, setSaved] = useState(false);

  const update = (patch) => {
    setProfile(p => ({ ...p, ...patch }));
    setSaved(false);
  };

  const [configChanged, setConfigChanged] = useState(false);
  const handleSave = () => {
    saveProfile(profile);
    setSaved(true);
    setConfigChanged(true);
    setTimeout(() => { setSaved(false); setConfigChanged(false); }, 3000);
  };

  // Live personalization preview
  const liveConfig = useMemo(() => getPersonalizedConfig(profile), [profile]);
  const liveModifiers = useMemo(() => getModifierDescriptions(liveConfig), [liveConfig]);
  const liveTiers = useMemo(() => getMusclesByTier(liveConfig), [liveConfig]);

  const isMetric = profile.unitPreference === "metric";
  const displayWeight = isMetric
    ? (profile.weightKg || "")
    : profile.weightKg ? Math.round(profile.weightKg * 2.205) : "";

  // Height helpers for imperial
  const totalInches = profile.heightCm ? profile.heightCm / 2.54 : null;
  const heightFt = totalInches !== null ? Math.floor(totalInches / 12) : "";
  const heightIn = totalInches !== null ? Math.round(totalInches % 12) : "";

  const setHeightImperial = (ft, inches) => {
    const f = parseInt(ft) || 0;
    const i = parseInt(inches) || 0;
    if (f === 0 && i === 0) { update({ heightCm: null }); return; }
    update({ heightCm: (f * 12 + i) * 2.54 });
  };

  const setWeight = (val) => {
    const num = parseFloat(val);
    if (isNaN(num)) { update({ weightKg: null }); return; }
    update({ weightKg: isMetric ? num : parseFloat((num / 2.205).toFixed(2)) });
  };

  const selectStyle = {
    ...inputStyle(t),
    appearance: "none",
    WebkitAppearance: "none",
    backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath fill='%236b7280' d='M2 4l4 4 4-4'/%3E%3C/svg%3E")`,
    backgroundRepeat: "no-repeat",
    backgroundPosition: "right 12px center",
    paddingRight: 32,
  };

  const toggleList = (key, id) => {
    const list = profile[key] || [];
    update({ [key]: list.includes(id) ? list.filter(x => x !== id) : [...list, id] });
  };

  const sectionStyle = { background: t.surface, borderRadius: 20, padding: 28, marginBottom: 20, boxShadow: t.shadow };
  const sectionTitle = { fontSize: 13, fontWeight: 600, color: t.textMuted, marginBottom: 18 };

  return (
    <div style={{ maxWidth: 640, margin: "0 auto", padding: "28px 24px", color: t.text }}>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 28 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <button onClick={onBack} style={{ background: t.surface, border: `1px solid ${t.border}`, borderRadius: 12, cursor: "pointer", color: t.colors.primary, fontSize: 13, padding: "8px 16px", fontWeight: 500 }}>{"\u2190"} Back</button>
          <h1 style={{ fontSize: 24, fontWeight: 800, letterSpacing: -0.5, color: t.text }}>Your Profile</h1>
        </div>
        <button onClick={handleSave} style={{
          padding: "10px 28px", borderRadius: 14, fontSize: 13, fontWeight: 600, cursor: "pointer",
          background: saved ? t.alpha.success._12 : t.ctaBg,
          border: "none",
          color: saved ? t.colors.success : t.ctaText,
          transition: "all 0.2s",
        }}>{saved ? "\u2713 Saved" : "Save Changes"}</button>
      </div>

      {/* Personal Info */}
      <div style={sectionStyle}>
        <div style={sectionTitle}>Personal Info</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, color: t.textMuted, marginBottom: 6, display: "block" }}>Display Name</label>
            <input value={profile.displayName} onChange={e => update({ displayName: e.target.value })} style={inputStyle(t)} />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: t.textMuted, marginBottom: 6, display: "block" }}>Age</label>
              <select
                value={profile.age || ""}
                onChange={e => update({ age: e.target.value ? parseInt(e.target.value) : null })}
                style={selectStyle}
              >
                <option value="">Select</option>
                {Array.from({ length: 101 }, (_, i) => (
                  <option key={i} value={i}>{i}</option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: t.textMuted, marginBottom: 6, display: "block" }}>Height {isMetric ? "(cm)" : ""}</label>
              {isMetric ? (
                <select
                  value={profile.heightCm ? Math.round(profile.heightCm) : ""}
                  onChange={e => update({ heightCm: e.target.value ? parseInt(e.target.value) : null })}
                  style={selectStyle}
                >
                  <option value="">Select</option>
                  {Array.from({ length: 81 }, (_, i) => 120 + i).map(cm => (
                    <option key={cm} value={cm}>{cm} cm</option>
                  ))}
                </select>
              ) : (
                <div style={{ display: "flex", gap: 4 }}>
                  <select
                    value={heightFt || ""}
                    onChange={e => setHeightImperial(e.target.value, heightIn)}
                    style={{ ...selectStyle, width: "50%" }}
                  >
                    <option value="">ft</option>
                    {Array.from({ length: 5 }, (_, i) => i + 4).map(ft => (
                      <option key={ft} value={ft}>{ft}'</option>
                    ))}
                  </select>
                  <select
                    value={heightIn || ""}
                    onChange={e => setHeightImperial(heightFt, e.target.value)}
                    style={{ ...selectStyle, width: "50%" }}
                  >
                    <option value="">in</option>
                    {Array.from({ length: 12 }, (_, i) => (
                      <option key={i} value={i}>{i}"</option>
                    ))}
                  </select>
                </div>
              )}
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: t.textMuted, marginBottom: 6, display: "block" }}>Weight ({isMetric ? "kg" : "lbs"})</label>
              <input type="number" value={displayWeight} onChange={e => setWeight(e.target.value)} style={inputStyle(t)} />
            </div>
          </div>
          <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
            <label style={{ fontSize: 12, fontWeight: 600, color: t.textMuted }}>Sex</label>
            <div style={{ display: "flex", gap: 6 }}>
              {["male", "female", "prefer_not_to_say"].map(s => (
                <button key={s} onClick={() => update({ sex: s })} style={chipStyle(t, profile.sex === s)}>
                  {s === "prefer_not_to_say" ? "Prefer not to say" : s.charAt(0).toUpperCase() + s.slice(1)}
                </button>
              ))}
            </div>
          </div>
          <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
            <label style={{ fontSize: 12, fontWeight: 600, color: t.textMuted }}>Units</label>
            <div style={{ display: "inline-flex", gap: 4, background: t.surface2, borderRadius: 14, padding: 4 }}>
              {["imperial", "metric"].map(u => (
                <button key={u} onClick={() => update({ unitPreference: u })} style={{
                  padding: "7px 16px", borderRadius: 10, border: "none", cursor: "pointer",
                  background: profile.unitPreference === u ? t.surface : "transparent",
                  color: profile.unitPreference === u ? t.text : t.textDim,
                  fontSize: 12, fontWeight: profile.unitPreference === u ? 600 : 400,
                  boxShadow: profile.unitPreference === u ? t.shadow : "none",
                  transition: "all 0.2s ease",
                }}>{u === "imperial" ? "Imperial" : "Metric"}</button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Training Preferences */}
      <div style={sectionStyle}>
        <div style={sectionTitle}>Training Preferences</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          {/* Experience */}
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, color: t.textMuted, marginBottom: 8, display: "block" }}>Experience Level</label>
            <div style={{ display: "flex", gap: 8 }}>
              {EXPERIENCE_OPTIONS.map(opt => (
                <button key={opt.id} onClick={() => update({ experienceLevel: opt.id })} style={chipStyle(t, profile.experienceLevel === opt.id)}>
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Goals */}
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, color: t.textMuted, marginBottom: 8, display: "block" }}>Primary Goal</label>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {GOAL_OPTIONS.map(opt => (
                <button key={opt.id} onClick={() => {
                  const sg = (profile.secondaryGoals || []).filter(g => g !== opt.id);
                  update({ primaryGoal: opt.id, secondaryGoals: sg });
                }} style={chipStyle(t, profile.primaryGoal === opt.id)}>
                  {opt.icon} {opt.label}
                </button>
              ))}
            </div>
          </div>

          {profile.primaryGoal && (
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: t.textMuted, marginBottom: 8, display: "block" }}>Secondary Goals</label>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {GOAL_OPTIONS.filter(g => g.id !== profile.primaryGoal).map(opt => (
                  <button key={opt.id} onClick={() => toggleList("secondaryGoals", opt.id)} style={chipStyle(t, (profile.secondaryGoals || []).includes(opt.id))}>
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Schedule */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: t.textMuted, marginBottom: 8, display: "block" }}>Training Days / Week</label>
              <div style={{ display: "flex", gap: 6 }}>
                {[2, 3, 4, 5, 6, 7].map(n => (
                  <button key={n} onClick={() => update({ trainingDaysPerWeek: n })} style={{
                    width: 40, height: 40, borderRadius: 12,
                    border: `1.5px solid ${profile.trainingDaysPerWeek === n ? t.colors.primary : t.border}`,
                    background: profile.trainingDaysPerWeek === n ? t.alpha.primary._8 : t.surface,
                    color: profile.trainingDaysPerWeek === n ? t.colors.primary : t.text,
                    fontSize: 14, fontWeight: 700, cursor: "pointer",
                    display: "flex", alignItems: "center", justifyContent: "center",
                  }}>{n}</button>
                ))}
              </div>
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: t.textMuted, marginBottom: 8, display: "block" }}>Session Duration</label>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {SESSION_DURATIONS.map(d => (
                  <button key={d} onClick={() => update({ sessionDuration: d })} style={chipStyle(t, profile.sessionDuration === d)}>
                    {d}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Equipment */}
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, color: t.textMuted, marginBottom: 8, display: "block" }}>Available Equipment</label>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
              {EQUIPMENT_OPTIONS.map(opt => (
                <button key={opt.id} onClick={() => toggleList("equipment", opt.id)} style={cardStyle(t, (profile.equipment || []).includes(opt.id))}>
                  {opt.icon} {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Focus Muscles */}
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, color: t.textMuted, marginBottom: 8, display: "block" }}>Focus Muscles</label>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {FOCUS_MUSCLES.map(m => (
                <button key={m} onClick={() => toggleList("focusMuscles", m)} style={chipStyle(t, (profile.focusMuscles || []).includes(m))}>
                  {m}
                </button>
              ))}
            </div>
          </div>

          {/* Injuries */}
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, color: t.textMuted, marginBottom: 6, display: "block" }}>Injuries / Limitations</label>
            <div style={{ fontSize: 11, color: t.textDim, marginBottom: 10, lineHeight: 1.4 }}>
              Injured areas are excluded from plan scoring. Atlas will not penalize you for avoiding these movements and will adjust your training goals accordingly.
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
              {INJURY_OPTIONS.map(opt => (
                <button key={opt.id} onClick={() => toggleList("injuries", opt.id)} style={cardStyle(t, (profile.injuries || []).includes(opt.id))}>
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Personalization Preview */}
      <div style={sectionStyle}>
        <div style={sectionTitle}>Personalization Preview</div>
        {liveModifiers.length > 0 ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 12 }}>
            {liveModifiers.map((d, i) => (
              <div key={i} style={{ fontSize: 12, color: t.textMuted }}>
                <span style={{ fontWeight: 600, color: t.text }}>{d.label}:</span> {d.value}
              </div>
            ))}
          </div>
        ) : (
          <div style={{ fontSize: 12, color: t.textDim, marginBottom: 12 }}>Standard baseline, no adjustments active.</div>
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          {liveTiers.priority.length > 0 && (
            <div style={{ fontSize: 11 }}>
              <span style={{ fontWeight: 600, color: "#22C55E" }}>Priority: </span>
              <span style={{ color: t.textMuted }}>{liveTiers.priority.map(m => m.muscle).join(", ")}</span>
            </div>
          )}
          {liveTiers.supporting.length > 0 && (
            <div style={{ fontSize: 11 }}>
              <span style={{ fontWeight: 600, color: "#3B82F6" }}>Supporting: </span>
              <span style={{ color: t.textMuted }}>{liveTiers.supporting.map(m => m.muscle).join(", ")}</span>
            </div>
          )}
          {liveTiers.maintenance.length > 0 && (
            <div style={{ fontSize: 11 }}>
              <span style={{ fontWeight: 600, color: "#94A3B8" }}>Maintenance: </span>
              <span style={{ color: t.textMuted }}>{liveTiers.maintenance.map(m => m.muscle).join(", ")}</span>
            </div>
          )}
          {liveTiers.excluded.length > 0 && (
            <div style={{ fontSize: 11 }}>
              <span style={{ fontWeight: 600, color: "#EF4444" }}>Excluded: </span>
              <span style={{ color: t.textMuted }}>{liveTiers.excluded.map(m => m.muscle).join(", ")}</span>
            </div>
          )}
        </div>
        {configChanged && (
          <div style={{ fontSize: 11, color: t.colors.success, marginTop: 10, fontStyle: "italic" }}>
            Your plan scores will update to reflect these changes.
          </div>
        )}
      </div>
    </div>
  );
}
