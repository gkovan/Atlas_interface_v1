import { useMemo, useState } from "react";
import { GOAL_OPTIONS, EQUIPMENT_OPTIONS, INJURY_OPTIONS } from "./constants.js";
import { getSplitRecommendation } from "./getSplitRecommendation.js";
import { getPersonalizedConfig, getModifierDescriptions, getMusclesByTier } from "../../utils/personalization-engine.js";
import { rankPlans } from "../../utils/plan-engine.js";
import { SPLIT_PRESETS } from "../../data/split-presets.js";
import { PLAN_TEMPLATES } from "../../data/plan-templates.js";
import { cardStyle } from "./styles.js";

export default function StepSmartMatch({ profile, selectedPlanKey, onSelectPlan, t }) {
  const [showFullProfile, setShowFullProfile] = useState(false);

  const rec = getSplitRecommendation(profile);
  const config = getPersonalizedConfig(profile);
  const modDescriptions = getModifierDescriptions(config);
  const tiers = getMusclesByTier(config);
  const ranked = useMemo(() => rankPlans(profile, SPLIT_PRESETS, PLAN_TEMPLATES), [profile]);

  const sectionStyle = { background: t.surface, borderRadius: 12, padding: 20, boxShadow: t.shadow };
  const labelStyle = { fontSize: 12, fontWeight: 600, color: t.textMuted, marginBottom: 8 };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Recommended Plans */}
      <div>
        <div style={{ ...labelStyle, marginBottom: 14, fontSize: 13 }}>Recommended for you</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {ranked.map((plan, i) => {
            const sel = selectedPlanKey === plan.key;
            return (
              <button
                key={plan.key}
                onClick={() => onSelectPlan(plan)}
                style={{
                  ...cardStyle(t, sel),
                  padding: "20px 24px",
                  position: "relative",
                }}
              >
                {i === 0 && (
                  <div style={{
                    position: "absolute", top: 12, right: 16,
                    fontSize: 10, fontWeight: 700, color: "#22C55E",
                    background: "rgba(34,197,94,0.08)", padding: "3px 10px",
                    borderRadius: 6,
                  }}>
                    Best match
                  </div>
                )}
                <div style={{ fontSize: 16, fontWeight: 700, color: sel ? t.colors.primary : t.text, marginBottom: 4 }}>
                  {plan.name}
                </div>
                <div style={{ fontSize: 12, color: t.textMuted, marginBottom: 8, lineHeight: 1.5 }}>
                  {plan.description}
                </div>
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <span style={{
                    fontSize: 10, padding: "2px 8px", borderRadius: 6,
                    background: t.surface2, color: t.textDim,
                  }}>
                    {plan.daysPerWeek}x/wk
                  </span>
                  {plan.author && (
                    <span style={{
                      fontSize: 10, padding: "2px 8px", borderRadius: 6,
                      background: t.surface2, color: t.textDim,
                    }}>
                      by {plan.author}
                    </span>
                  )}
                  <span style={{
                    fontSize: 10, padding: "2px 8px", borderRadius: 6,
                    background: t.surface2, color: t.textDim,
                  }}>
                    {plan.difficulty}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Or browse all — link to builder Step 0 */}
      <div style={{ textAlign: "center", padding: "4px 0" }}>
        <button
          onClick={() => onSelectPlan({ key: "__browse__", type: "browse" })}
          style={{
            background: "none", border: "none", cursor: "pointer",
            fontSize: 12, color: t.textDim,
            borderBottom: `1px dashed ${t.textFaint}`,
            paddingBottom: 1,
          }}
        >
          Browse all templates in the builder
        </button>
      </div>

      {/* Personalized Profile Summary */}
      <div style={{ ...sectionStyle, border: `1px solid ${t.border}`, marginTop: 8 }}>
        <button
          onClick={() => setShowFullProfile(!showFullProfile)}
          style={{
            display: "flex", justifyContent: "space-between", alignItems: "center",
            width: "100%", background: "none", border: "none", cursor: "pointer",
            padding: 0,
          }}
        >
          <span style={{ ...labelStyle, marginBottom: 0, color: t.text }}>Your Atlas Profile</span>
          <span style={{ fontSize: 11, color: t.textDim }}>
            {showFullProfile ? "\u25B2 Less" : "\u25BC More"}
          </span>
        </button>

        {/* Always show quick summary */}
        <div style={{ marginTop: 12, display: "flex", gap: 8, flexWrap: "wrap" }}>
          {profile.experienceLevel && (
            <span style={{ fontSize: 11, padding: "4px 10px", borderRadius: 8, background: t.surface2, color: t.textMuted }}>
              {profile.experienceLevel.charAt(0).toUpperCase() + profile.experienceLevel.slice(1)}
            </span>
          )}
          {profile.primaryGoal && (
            <span style={{ fontSize: 11, padding: "4px 10px", borderRadius: 8, background: t.surface2, color: t.textMuted }}>
              {GOAL_OPTIONS.find(g => g.id === profile.primaryGoal)?.label}
            </span>
          )}
          {profile.dayRange && (
            <span style={{ fontSize: 11, padding: "4px 10px", borderRadius: 8, background: t.surface2, color: t.textMuted }}>
              {profile.dayRange.min}-{profile.dayRange.max} days/wk
            </span>
          )}
          {profile.equipment.length > 0 && (
            <span style={{ fontSize: 11, padding: "4px 10px", borderRadius: 8, background: t.surface2, color: t.textMuted }}>
              {profile.equipment.length} equipment type{profile.equipment.length !== 1 ? "s" : ""}
            </span>
          )}
        </div>

        {showFullProfile && (
          <div style={{ marginTop: 16, display: "flex", flexDirection: "column", gap: 12 }}>
            {/* Personalization modifiers */}
            {modDescriptions.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {modDescriptions.map((d, i) => (
                  <div key={i} style={{ fontSize: 12, color: t.textMuted, lineHeight: 1.4 }}>
                    <span style={{ fontWeight: 600, color: t.text }}>{d.label}:</span> {d.value}
                  </div>
                ))}
              </div>
            )}

            {/* Muscle tiers */}
            {tiers.priority.length > 0 && (
              <div>
                <span style={{ fontSize: 11, fontWeight: 600, color: "#22C55E" }}>Priority: </span>
                <span style={{ fontSize: 11, color: t.textMuted }}>
                  {tiers.priority.slice(0, 5).map(m => m.muscle).join(", ")}
                  {tiers.priority.length > 5 ? ` +${tiers.priority.length - 5}` : ""}
                </span>
              </div>
            )}
            {tiers.maintenance.length > 0 && (
              <div>
                <span style={{ fontSize: 11, fontWeight: 600, color: "#94A3B8" }}>Maintenance: </span>
                <span style={{ fontSize: 11, color: t.textMuted }}>
                  {tiers.maintenance.slice(0, 5).map(m => m.muscle).join(", ")}
                  {tiers.maintenance.length > 5 ? ` +${tiers.maintenance.length - 5}` : ""}
                </span>
              </div>
            )}
            {tiers.excluded.length > 0 && (
              <div>
                <span style={{ fontSize: 11, fontWeight: 600, color: "#EF4444" }}>Protected: </span>
                <span style={{ fontSize: 11, color: t.textMuted }}>
                  {tiers.excluded.map(m => m.muscle).join(", ")}
                </span>
              </div>
            )}

            {/* Equipment */}
            <div>
              <div style={{ fontSize: 11, fontWeight: 600, color: t.textMuted, marginBottom: 4 }}>Equipment</div>
              <div style={{ fontSize: 11, color: t.text }}>
                {profile.equipment.map(e => EQUIPMENT_OPTIONS.find(o => o.id === e)?.label).filter(Boolean).join(", ") || "None"}
              </div>
            </div>

            <div style={{ fontSize: 10, color: t.textFaint, fontStyle: "italic" }}>
              You can update any of this later in Profile settings.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
