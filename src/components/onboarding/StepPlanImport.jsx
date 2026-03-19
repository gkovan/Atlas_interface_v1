import { useState, useRef } from "react";
import { cardStyle } from "./styles.js";

export default function StepPlanImport({ onImport, onBuildFromScratch, t }) {
  const [importMode, setImportMode] = useState(null); // "file" | "paste" | null
  const [pasteText, setPasteText] = useState("");
  const [error, setError] = useState(null);
  const [importedPlan, setImportedPlan] = useState(null);
  const fileInputRef = useRef(null);

  const handleFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);

    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = JSON.parse(ev.target.result);
        validateAndSetPlan(data);
      } catch {
        setError("Could not parse file. Please upload a valid JSON plan file.");
      }
    };
    reader.readAsText(file);
  };

  const handlePaste = () => {
    setError(null);
    try {
      const data = JSON.parse(pasteText.trim());
      validateAndSetPlan(data);
    } catch {
      setError("Could not parse text. Please paste valid JSON.");
    }
  };

  const validateAndSetPlan = (data) => {
    // Basic validation
    if (!data.weekTemplate || !Array.isArray(data.weekTemplate)) {
      setError("Invalid plan format: missing weekTemplate array.");
      return;
    }
    if (data.weekTemplate.length !== 7) {
      setError("Invalid plan format: weekTemplate must have 7 days.");
      return;
    }
    setImportedPlan(data);
    setError(null);
  };

  if (importedPlan) {
    const trainingDays = importedPlan.weekTemplate.filter(d => !d.isRest && d.exercises?.length > 0).length;
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <div style={{ ...cardStyle(t, true), padding: 24 }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: t.colors.primary, marginBottom: 8 }}>
            Plan imported successfully
          </div>
          <div style={{ fontSize: 13, color: t.textMuted, lineHeight: 1.5 }}>
            {importedPlan.splitName || "Custom Plan"} — {trainingDays} training day{trainingDays !== 1 ? "s" : ""}/week
          </div>
        </div>
        <div style={{ display: "flex", gap: 12 }}>
          <button
            onClick={() => { setImportedPlan(null); setError(null); }}
            style={{
              flex: 1, padding: "12px 20px", borderRadius: 10, fontSize: 13,
              fontWeight: 600, cursor: "pointer",
              background: "transparent", border: `1px solid ${t.border}`, color: t.textMuted,
            }}
          >
            Try another
          </button>
          <button
            onClick={() => onImport(importedPlan)}
            style={{
              flex: 1, padding: "12px 20px", borderRadius: 10, fontSize: 13,
              fontWeight: 700, cursor: "pointer",
              background: t.alpha.success._12, border: `1px solid ${t.alpha.success._40}`,
              color: t.colors.success,
            }}
          >
            Open in Builder
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <button
        onClick={onBuildFromScratch}
        style={{ ...cardStyle(t, false), padding: "24px 24px" }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <span style={{ fontSize: 24 }}>{"\u270F\uFE0F"}</span>
          <div>
            <div style={{ fontSize: 15, fontWeight: 700, color: t.text, marginBottom: 4 }}>
              Build from scratch
            </div>
            <div style={{ fontSize: 12, color: t.textMuted }}>
              Start with a blank slate in the Plan Builder
            </div>
          </div>
        </div>
      </button>

      <button
        onClick={() => { setImportMode("file"); setError(null); }}
        style={{ ...cardStyle(t, importMode === "file"), padding: "24px 24px" }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <span style={{ fontSize: 24 }}>{"\uD83D\uDCC1"}</span>
          <div>
            <div style={{ fontSize: 15, fontWeight: 700, color: importMode === "file" ? t.colors.primary : t.text, marginBottom: 4 }}>
              Import from file
            </div>
            <div style={{ fontSize: 12, color: t.textMuted }}>
              Upload a JSON plan file
            </div>
          </div>
        </div>
      </button>

      {importMode === "file" && (
        <div style={{ padding: "0 8px" }}>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            onChange={handleFile}
            style={{ display: "none" }}
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            style={{
              width: "100%", padding: "14px 20px", borderRadius: 10,
              border: `2px dashed ${t.border}`, background: t.surface,
              color: t.textMuted, fontSize: 13, fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Choose file...
          </button>
        </div>
      )}

      <button
        onClick={() => { setImportMode("paste"); setError(null); }}
        style={{ ...cardStyle(t, importMode === "paste"), padding: "24px 24px" }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <span style={{ fontSize: 24 }}>{"\uD83D\uDCCB"}</span>
          <div>
            <div style={{ fontSize: 15, fontWeight: 700, color: importMode === "paste" ? t.colors.primary : t.text, marginBottom: 4 }}>
              Paste plan data
            </div>
            <div style={{ fontSize: 12, color: t.textMuted }}>
              Paste JSON plan data from clipboard
            </div>
          </div>
        </div>
      </button>

      {importMode === "paste" && (
        <div style={{ padding: "0 8px" }}>
          <textarea
            value={pasteText}
            onChange={e => setPasteText(e.target.value)}
            placeholder='Paste your plan JSON here...'
            rows={6}
            style={{
              width: "100%", padding: 12, borderRadius: 10,
              border: `1px solid ${t.border}`, background: t.surface,
              color: t.text, fontSize: 12, fontFamily: "monospace",
              resize: "vertical", outline: "none",
            }}
          />
          <button
            onClick={handlePaste}
            disabled={!pasteText.trim()}
            style={{
              marginTop: 8, padding: "10px 20px", borderRadius: 10,
              fontSize: 13, fontWeight: 600, cursor: pasteText.trim() ? "pointer" : "default",
              background: pasteText.trim() ? t.alpha.primary._12 : t.surface2,
              border: `1px solid ${pasteText.trim() ? t.colors.primary : t.border}`,
              color: pasteText.trim() ? t.colors.primary : t.textDim,
            }}
          >
            Parse
          </button>
        </div>
      )}

      {error && (
        <div style={{
          fontSize: 12, color: "#EF4444", padding: "10px 14px",
          background: "rgba(239,68,68,0.08)", borderRadius: 8,
        }}>
          {error}
        </div>
      )}
    </div>
  );
}
