import { useNavigate, useParams, Navigate } from "react-router-dom";
import { useTheme } from "../context/theme.js";
import MonthView from "../components/MonthView.jsx";
import WeekView from "../components/WeekView.jsx";
import DayView from "../components/DayView.jsx";

export function MonthRoute() {
  const navigate = useNavigate();
  return <MonthView onWeek={(wi) => navigate(`/plan/week/${wi}`)} onDay={(wi, di) => navigate(`/plan/week/${wi}/day/${di}`)} />;
}

export function WeekRoute({ monthData }) {
  const { weekIdx } = useParams();
  const navigate = useNavigate();
  const wi = parseInt(weekIdx, 10);
  const week = monthData[wi];
  if (!week) return <Navigate to="/plan" replace />;
  return (
    <WeekView
      week={week}
      onDay={(di) => navigate(`/plan/week/${wi}/day/${di}`)}
      onBack={() => navigate("/plan")}
      onPrevWeek={wi > 0 ? () => navigate(`/plan/week/${wi - 1}`) : null}
      onNextWeek={wi < monthData.length - 1 ? () => navigate(`/plan/week/${wi + 1}`) : null}
    />
  );
}

export function DayRoute({ monthData, plan }) {
  const t = useTheme();
  const { weekIdx, dayIdx } = useParams();
  const navigate = useNavigate();
  const wi = parseInt(weekIdx, 10);
  const di = parseInt(dayIdx, 10);
  const week = monthData[wi];
  const day = week?.days[di];
  if (!day) return <Navigate to="/plan" replace />;

  // Compute prev/next day navigation (crosses week boundaries)
  let onPrevDay = null;
  let onNextDay = null;
  if (di > 0) {
    onPrevDay = () => navigate(`/plan/week/${wi}/day/${di - 1}`);
  } else if (wi > 0) {
    const prevWeek = monthData[wi - 1];
    onPrevDay = () => navigate(`/plan/week/${wi - 1}/day/${prevWeek.days.length - 1}`);
  }
  if (di < week.days.length - 1) {
    onNextDay = () => navigate(`/plan/week/${wi}/day/${di + 1}`);
  } else if (wi < monthData.length - 1) {
    onNextDay = () => navigate(`/plan/week/${wi + 1}/day/0`);
  }

  if (day.isRest) {
    return (
      <div>
        <button onClick={() => navigate(`/plan/week/${wi}`)} style={{ fontSize: 12, color: t.colors.primary, background: "none", border: "none", cursor: "pointer", marginBottom: 16 }}>&larr; Back to Week</button>
        <div style={{ background: t.surface, border: `1px solid ${t.border}`, borderRadius: 16, padding: 60, textAlign: "center" }}>
          <div style={{ fontSize: 48, marginBottom: 12 }}>😴</div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 12, marginBottom: 8 }}>
            {onPrevDay && (
              <button onClick={onPrevDay} style={{
                width: 32, height: 32, borderRadius: 8, border: `1px solid ${t.border}`,
                background: t.surface, cursor: "pointer", display: "flex", alignItems: "center",
                justifyContent: "center", color: t.textMuted, flexShrink: 0,
              }}>
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                  <path d="M10 12L6 8L10 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </button>
            )}
            <div style={{ fontSize: 22, fontWeight: 700, color: t.text }}>Rest Day</div>
            {onNextDay && (
              <button onClick={onNextDay} style={{
                width: 32, height: 32, borderRadius: 8, border: `1px solid ${t.border}`,
                background: t.surface, cursor: "pointer", display: "flex", alignItems: "center",
                justifyContent: "center", color: t.textMuted, flexShrink: 0,
              }}>
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                  <path d="M6 4L10 8L6 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </button>
            )}
          </div>
          <div style={{ fontSize: 14, color: t.textDim, marginTop: 8 }}>Recovery is part of the plan.</div>
        </div>
      </div>
    );
  }
  return <DayView day={day} planId={plan.planId} onBack={() => navigate(`/plan/week/${wi}`)} onPrevDay={onPrevDay} onNextDay={onNextDay} />;
}
