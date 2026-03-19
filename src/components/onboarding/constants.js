export const EQUIPMENT_OPTIONS = [
  { id: "full_gym", label: "Full Commercial Gym", icon: "\uD83C\uDFCB\uFE0F" },
  { id: "home_barbell", label: "Home Gym (Barbell + Rack + Bench)", icon: "\uD83C\uDFE0" },
  { id: "dumbbells_bench", label: "Dumbbells + Bench", icon: "\uD83D\uDCAA" },
  { id: "dumbbells_only", label: "Dumbbells Only", icon: "\uD83D\uDD25" },
  { id: "kettlebells", label: "Kettlebells", icon: "\u{1FA86}" },
  { id: "bands", label: "Resistance Bands", icon: "\u{1F4CF}" },
  { id: "bodyweight", label: "Bodyweight Only", icon: "\u{1F9D8}" },
  { id: "cables", label: "Cable Machine", icon: "\u{1F517}" },
  { id: "smith_machine", label: "Smith Machine", icon: "\u2699\uFE0F" },
];

export const INJURY_OPTIONS = [
  { id: "lower_back", label: "Lower Back" },
  { id: "shoulder", label: "Shoulder / Rotator Cuff" },
  { id: "knee", label: "Knee" },
  { id: "wrist", label: "Wrist" },
  { id: "elbow", label: "Elbow" },
  { id: "hip", label: "Hip" },
  { id: "neck", label: "Neck" },
  { id: "ankle", label: "Ankle" },
];

export const FOCUS_MUSCLES = [
  "Chest", "Back", "Shoulders", "Quads", "Hamstrings", "Glutes",
  "Biceps", "Triceps", "Calves", "Core", "Forearms", "Traps",
];

export const GOAL_OPTIONS = [
  { id: "hypertrophy", label: "Hypertrophy", desc: "Build muscle size and definition", icon: "\uD83D\uDCAA" },
  { id: "strength", label: "Strength", desc: "Get stronger on compound lifts", icon: "\uD83C\uDFCB\uFE0F" },
  { id: "endurance", label: "Endurance", desc: "Improve work capacity and muscular endurance", icon: "\u26A1" },
  { id: "recomp", label: "Recomp", desc: "Lose fat and gain muscle simultaneously", icon: "\uD83D\uDD25" },
  { id: "general_fitness", label: "General Fitness", desc: "Overall health and functional strength", icon: "\u2764\uFE0F" },
];

export const EXPERIENCE_OPTIONS = [
  { id: "beginner", label: "Beginner", desc: "New to lifting or less than 6 months consistent training" },
  { id: "intermediate", label: "Intermediate", desc: "6 months to 2 years of consistent, structured training" },
  { id: "advanced", label: "Advanced", desc: "2+ years of structured training, familiar with periodization" },
];

export const SESSION_DURATIONS = ["30 min", "45 min", "60 min", "75 min", "90+ min"];

export const DAY_RANGE_OPTIONS = [
  { id: "2-3", label: "2-3 days", min: 2, max: 3 },
  { id: "3-4", label: "3-4 days", min: 3, max: 4 },
  { id: "4-5", label: "4-5 days", min: 4, max: 5 },
  { id: "5-6", label: "5-6 days", min: 5, max: 6 },
  { id: "6+", label: "6+ days", min: 6, max: 7 },
];

export const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const WEEKDAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

export const STEPS = [
  { title: "About You", subtitle: "This helps us make better recommendations" },
  { title: "Fitness Background", subtitle: "Tell us about your training experience" },
  { title: "What brings you to Atlas?", subtitle: "We'll tailor the next steps to fit your needs" },
  // Path B only:
  { title: "Your Goals", subtitle: "What are you working toward?" },
  { title: "Your Schedule", subtitle: "When and how often do you want to train?" },
  { title: "Your Plan", subtitle: "Here's what Atlas recommends based on your profile" },
];
