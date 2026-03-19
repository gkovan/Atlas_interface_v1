import { useState } from "react";
import { WEEKDAY_LABELS, WEEKDAY_KEYS } from "./constants.js";

const AVAILABILITY_STATES = {
  available: { label: "Available", color: "#22C55E" },
  maybe: { label: "Maybe", color: "#F59E0B" },
  unavailable: { label: "Unavailable", color: null },
};

function getDefaultAvailability() {
  const avail = {};
  WEEKDAY_KEYS.forEach(key => { avail[key] = "unavailable"; });
  return avail;
}

export default function DayAvailability({ value, onChange, t }) {
  const [advancedMode, setAdvancedMode] = useState(false);
  const availability = value || getDefaultAvailability();

  const toggleDay = (dayKey) => {
    const next = { ...availability };
    if (advancedMode) {
      // Cycle: unavailable → available → maybe → unavailable
      const cycle = { unavailable: "available", available: "maybe", maybe: "unavailable" };
      next[dayKey] = cycle[next[dayKey]] || "available";
    } else {
      // Simple toggle: unavailable ↔ available
      next[dayKey] = next[dayKey] === "available" ? "unavailable" : "available";
    }
    onChange(next);
  };

  const selectedCount = WEEKDAY_KEYS.filter(k => availability[k] === "available").length;
  const maybeCount = WEEKDAY_KEYS.filter(k => availability[k] === "maybe").length;

  return (
    <div>
      {/* Week calendar strip */}
      <div style={{
        display: "flex",
        border: `1px solid ${t.border}`,
        borderRadius: 12,
        overflow: "hidden",
        marginBottom: 16,
      }}>
        {WEEKDAY_KEYS.map((key, i) => {
          const state = availability[key] || "unavailable";
          const stateInfo = AVAILABILITY_STATES[state];
          const isActive = state !== "unavailable";
          return (
            <button
              key={key}
              onClick={() => toggleDay(key)}
              style={{
                flex: 1,
                padding: "10px 0 8px",
                border: "none",
                borderRight: i < WEEKDAY_KEYS.length - 1 ? `1px solid ${t.border}` : "none",
                borderBottom: isActive ? `3px solid ${stateInfo.color}` : "3px solid transparent",
                background: isActive ? `${stateInfo.color}10` : t.surface,
                color: isActive ? stateInfo.color : t.textDim,
                cursor: "pointer",
                display: "flex", flexDirection: "column", alignItems: "center", gap: 2,
                transition: "all 0.15s ease",
              }}
            >
              <span style={{ fontSize: 12, fontWeight: isActive ? 700 : 500 }}>{WEEKDAY_LABELS[i]}</span>
              {isActive && (
                <span style={{ fontSize: 10, lineHeight: 1 }}>
                  {state === "maybe" ? "?" : "\u2713"}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Summary */}
      <div style={{ fontSize: 12, color: t.textMuted, textAlign: "center", marginBottom: 12, minHeight: 18 }}>
        {selectedCount > 0 && <span style={{ color: "#22C55E", fontWeight: 600 }}>{selectedCount} day{selectedCount !== 1 ? "s" : ""} selected</span>}
        {maybeCount > 0 && <span style={{ color: "#F59E0B", fontWeight: 600, marginLeft: selectedCount > 0 ? 8 : 0 }}>{maybeCount} maybe</span>}
      </div>

      {/* Advanced toggle */}
      <div style={{ textAlign: "center" }}>
        <button
          onClick={() => setAdvancedMode(!advancedMode)}
          style={{
            background: "none", border: "none", cursor: "pointer",
            fontSize: 11, color: t.textDim,
            borderBottom: `1px dashed ${t.textFaint}`,
            paddingBottom: 1,
          }}
        >
          {advancedMode ? "Simple mode" : "Advanced: set maybe days"}
        </button>
      </div>

      {/* Legend for advanced mode */}
      {advancedMode && (
        <div style={{
          display: "flex", gap: 16, justifyContent: "center",
          marginTop: 12, fontSize: 11, color: t.textDim,
        }}>
          {Object.entries(AVAILABILITY_STATES).map(([key, info]) => (
            <div key={key} style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <div style={{
                width: 8, height: 8, borderRadius: "50%",
                background: info.color || t.textFaint,
              }} />
              <span>{info.label}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export { getDefaultAvailability };
