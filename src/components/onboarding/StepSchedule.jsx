import { DAY_RANGE_OPTIONS, SESSION_DURATIONS } from "./constants.js";
import { chipStyle } from "./styles.js";
import DayAvailability from "./DayAvailability.jsx";

export default function StepSchedule({ profile, onChange, t }) {
  const selectedRange = profile.dayRange
    ? DAY_RANGE_OPTIONS.find(r => r.min === profile.dayRange.min && r.max === profile.dayRange.max)
    : null;

  const handleRangeSelect = (range) => {
    onChange({
      ...profile,
      dayRange: { min: range.min, max: range.max },
      // Also set trainingDaysPerWeek for backward compat (use the midpoint)
      trainingDaysPerWeek: Math.round((range.min + range.max) / 2),
    });
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
      <div>
        <label style={{ fontSize: 12, fontWeight: 600, color: t.textMuted, marginBottom: 12, display: "block" }}>
          How many days can you train?
        </label>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {DAY_RANGE_OPTIONS.map(range => (
            <button
              key={range.id}
              onClick={() => handleRangeSelect(range)}
              style={chipStyle(t, selectedRange?.id === range.id)}
            >
              {range.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label style={{ fontSize: 12, fontWeight: 600, color: t.textMuted, marginBottom: 12, display: "block" }}>
          Which days work for you?
        </label>
        <DayAvailability
          value={profile.dayAvailability}
          onChange={(avail) => onChange({ ...profile, dayAvailability: avail })}
          t={t}
        />
      </div>

      <div>
        <label style={{ fontSize: 12, fontWeight: 600, color: t.textMuted, marginBottom: 12, display: "block" }}>
          Typical Session Duration
        </label>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {SESSION_DURATIONS.map(d => (
            <button key={d} onClick={() => onChange({ ...profile, sessionDuration: d })} style={chipStyle(t, profile.sessionDuration === d)}>
              {d}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
