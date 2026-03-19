import { useNavigate, useLocation } from "react-router-dom";
import { useTheme } from "../context/theme.js";

const NAV_ITEMS = [
  {
    key: "dashboard",
    label: "Home",
    path: "/dashboard",
    match: (p) => p === "/dashboard",
    icon: (color) => (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
        <polyline points="9 22 9 12 15 12 15 22" />
      </svg>
    ),
  },
  {
    key: "plan",
    label: "Plan",
    path: "/plan",
    match: (p) => p.startsWith("/plan"),
    icon: (color) => (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
        <line x1="16" y1="2" x2="16" y2="6" />
        <line x1="8" y1="2" x2="8" y2="6" />
        <line x1="3" y1="10" x2="21" y2="10" />
      </svg>
    ),
  },
  {
    key: "history",
    label: "History",
    path: "/history",
    match: (p) => p.startsWith("/history"),
    icon: (color) => (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
      </svg>
    ),
  },
  {
    key: "settings",
    label: "More",
    path: null, // handled via callback
    match: () => false,
    icon: (color) => (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="1" />
        <circle cx="12" cy="5" r="1" />
        <circle cx="12" cy="19" r="1" />
      </svg>
    ),
  },
];

export default function MobileNav({ onMorePress }) {
  const t = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  return (
    <nav
      className="mobile-only"
      style={{
        position: "fixed",
        bottom: 0,
        left: 0,
        right: 0,
        zIndex: 100,
        background: t.surface,
        borderTop: `1px solid ${t.border}`,
        paddingBottom: "env(safe-area-inset-bottom, 0px)",
        display: "flex",
        justifyContent: "space-around",
        alignItems: "center",
        height: "var(--mobile-nav-height)",
      }}
    >
      {NAV_ITEMS.map((item) => {
        const active = item.match(location.pathname);
        const color = active ? t.text : t.textDim;

        return (
          <button
            key={item.key}
            data-compact="true"
            onClick={() => {
              if (item.key === "settings") {
                onMorePress?.();
              } else {
                navigate(item.path);
              }
            }}
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 4,
              padding: "8px 0",
              background: "transparent",
              border: "none",
              cursor: "pointer",
              color,
              minHeight: 44,
              minWidth: 44,
              transition: "color 0.15s ease",
            }}
          >
            {item.icon(color)}
            <span
              style={{
                fontSize: 10,
                fontWeight: active ? 600 : 500,
                letterSpacing: "0.01em",
              }}
            >
              {item.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
