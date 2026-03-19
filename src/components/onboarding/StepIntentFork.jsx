import { cardStyle } from "./styles.js";

const INTENT_OPTIONS = [
  {
    id: "has_plan",
    label: "I have a plan",
    subtitle: "Import your existing program or build one from scratch",
    icon: "\uD83D\uDCCB",
  },
  {
    id: "explore",
    label: "Explore",
    subtitle: "Browse templates or let Atlas recommend a plan based on your goals",
    icon: "\u2728",
  },
];

export default function StepIntentFork({ profile, onChange, t }) {
  const intent = profile.onboardingIntent;

  // Suggest based on experience
  const suggested = profile.experienceLevel === "beginner" ? "explore"
    : profile.experienceLevel === "advanced" ? "has_plan"
    : null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {INTENT_OPTIONS.map(opt => {
        const sel = intent === opt.id;
        const isSuggested = suggested === opt.id;
        return (
          <button
            key={opt.id}
            onClick={() => onChange({ ...profile, onboardingIntent: opt.id })}
            style={{
              ...cardStyle(t, sel),
              padding: "28px 24px",
              position: "relative",
            }}
          >
            {isSuggested && (
              <div style={{
                position: "absolute", top: 12, right: 16,
                fontSize: 10, fontWeight: 600, color: t.colors.primary,
                background: t.alpha.primary._8, padding: "3px 10px",
                borderRadius: 6,
              }}>
                Recommended for you
              </div>
            )}
            <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
              <span style={{ fontSize: 28 }}>{opt.icon}</span>
              <div>
                <div style={{
                  fontSize: 17, fontWeight: 700,
                  color: sel ? t.colors.primary : t.text,
                  marginBottom: 4,
                }}>
                  {opt.label}
                </div>
                <div style={{ fontSize: 13, color: t.textMuted, lineHeight: 1.5 }}>
                  {opt.subtitle}
                </div>
              </div>
            </div>
          </button>
        );
      })}

      {/* Skip option — smaller, text-link style */}
      <button
        onClick={() => onChange({ ...profile, onboardingIntent: "skip" })}
        style={{
          background: "none",
          border: "none",
          cursor: "pointer",
          padding: "16px 0",
          textAlign: "center",
        }}
      >
        <span style={{
          fontSize: 13, color: t.textDim,
          borderBottom: `1px dashed ${t.textFaint}`,
          paddingBottom: 2,
        }}>
          Skip for now — I'll set up a plan later
        </span>
      </button>

      {/* Contextual info based on profile data */}
      {profile.equipment.length > 0 && (
        <div style={{
          fontSize: 12, color: t.textDim, textAlign: "center",
          marginTop: 8, lineHeight: 1.5,
        }}>
          Based on your equipment, Atlas has exercises ready for you
        </div>
      )}
    </div>
  );
}
