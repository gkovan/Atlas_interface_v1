import { useTheme } from "../context/theme.js";

export default function MobileSettingsSheet({ open, onClose, onEditPlan, onSignOut, onAIInsights, onProfile, onRestartOnboarding, themeMode, toggleTheme }) {
  const t = useTheme();
  if (!open) return null;

  const items = [
    onProfile && {
      label: "Profile",
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" />
        </svg>
      ),
      action: () => { onClose(); onProfile(); },
    },
    {
      label: "Edit Plan",
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
          <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
        </svg>
      ),
      action: () => { onClose(); onEditPlan(); },
    },
    onAIInsights && {
      label: "AI Insights",
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
        </svg>
      ),
      color: t.colors.pull,
      action: () => { onClose(); onAIInsights(); },
    },
    {
      label: themeMode === "dark" ? "Light Mode" : "Dark Mode",
      icon: themeMode === "dark" ? (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="5" /><line x1="12" y1="1" x2="12" y2="3" /><line x1="12" y1="21" x2="12" y2="23" /><line x1="4.22" y1="4.22" x2="5.64" y2="5.64" /><line x1="18.36" y1="18.36" x2="19.78" y2="19.78" /><line x1="1" y1="12" x2="3" y2="12" /><line x1="21" y1="12" x2="23" y2="12" /><line x1="4.22" y1="19.78" x2="5.64" y2="18.36" /><line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
        </svg>
      ) : (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
        </svg>
      ),
      action: () => { toggleTheme(); },
    },
    onRestartOnboarding && {
      label: "Restart Onboarding",
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="1 4 1 10 7 10" /><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
        </svg>
      ),
      action: () => { onClose(); onRestartOnboarding(); },
    },
  ].filter(Boolean);

  return (
    <>
      <div
        onClick={onClose}
        style={{
          position: "fixed",
          inset: 0,
          background: t.modalOverlay,
          zIndex: 200,
          animation: "fadeIn 0.15s ease-out",
        }}
      />
      <div
        style={{
          position: "fixed",
          bottom: 0,
          left: 0,
          right: 0,
          zIndex: 201,
          background: t.surface,
          borderRadius: "16px 16px 0 0",
          paddingBottom: "env(safe-area-inset-bottom, 0px)",
          animation: "slideUp 0.2s ease-out",
        }}
      >
        {/* Drag handle */}
        <div style={{ display: "flex", justifyContent: "center", padding: "12px 0 8px" }}>
          <div style={{ width: 36, height: 4, borderRadius: 2, background: t.borderLight }} />
        </div>

        <div style={{ padding: "0 16px 16px" }}>
          {items.map((item) => (
            <button
              key={item.label}
              onClick={item.action}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 14,
                width: "100%",
                padding: "14px 12px",
                background: "transparent",
                border: "none",
                borderRadius: 10,
                cursor: "pointer",
                color: item.color || t.text,
                fontSize: 15,
                fontWeight: 500,
                textAlign: "left",
              }}
            >
              <span style={{ color: item.color || t.textMuted, flexShrink: 0 }}>{item.icon}</span>
              {item.label}
            </button>
          ))}

          {/* Sign Out */}
          {onSignOut && (
            <button
              onClick={() => { onClose(); onSignOut(); }}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 14,
                width: "100%",
                padding: "14px 12px",
                background: "transparent",
                border: "none",
                borderRadius: 10,
                cursor: "pointer",
                color: t.colors.error,
                fontSize: 15,
                fontWeight: 500,
                textAlign: "left",
                marginTop: 8,
                borderTop: `1px solid ${t.border}`,
                paddingTop: 20,
              }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" />
              </svg>
              Sign Out
            </button>
          )}
        </div>
      </div>
    </>
  );
}
