// Exercise entries can be:
//   - A string (exercise ID): "barbell_bench_press"
//   - An object with optional supersetGroup: { id: "barbell_curl", supersetGroup: 1 }
// Exercises sharing the same supersetGroup number within a day are performed as a superset.
// Optional supersetStartSet (1-indexed): which set number to begin supersetting from.
//   Default is 1 (all sets). E.g., supersetStartSet: 3 means sets 1-2 are standalone,
//   sets 3+ are interleaved with the partner exercise.

export const SPLIT_PRESETS = {
  ppl: { name: "Push / Pull / Legs", shortName: "PPL", description: "Classic 6-day split. Each muscle group hit 2x/week.", daysPerWeek: 6, cycleLength: 3, tags: ["hypertrophy", "intermediate", "6-day"],
    weekTemplate: [
      { label: "Push A", exercises: ["barbell_bench_press", "overhead_press", "incline_db_press", { id: "cable_lateral_raise", supersetGroup: 1 }, { id: "tricep_pushdown", supersetGroup: 1 }] },
      { label: "Pull A", exercises: ["barbell_row", "pull_up", "seated_cable_row", { id: "face_pull", supersetGroup: 1 }, { id: "barbell_curl", supersetGroup: 1 }] },
      { label: "Legs A", exercises: ["barbell_back_squat", "romanian_deadlift", "leg_press", "leg_curl", "calf_raise"] },
      { label: "Rest", exercises: [] },
      { label: "Push B", exercises: ["dips", "incline_db_press", "dumbbell_fly", { id: "cable_lateral_raise", supersetGroup: 1 }, { id: "overhead_tri_ext", supersetGroup: 1 }] },
      { label: "Pull B", exercises: ["lat_pulldown", "barbell_row", { id: "reverse_fly", supersetGroup: 1 }, { id: "face_pull", supersetGroup: 1 }, "hammer_curl"] },
      { label: "Legs B", exercises: ["romanian_deadlift", "bulgarian_split_squat", "hip_thrust", { id: "leg_extension", supersetGroup: 1 }, { id: "calf_raise", supersetGroup: 1 }] },
    ],
  },
  upper_lower: { name: "Upper / Lower", shortName: "U/L", description: "4-day split alternating upper and lower body.", daysPerWeek: 4, cycleLength: 2, tags: ["hypertrophy", "beginner-intermediate", "4-day"],
    weekTemplate: [
      { label: "Upper A", exercises: [{ id: "barbell_bench_press", supersetGroup: 1 }, { id: "barbell_row", supersetGroup: 1 }, "overhead_press", "lat_pulldown", "cable_lateral_raise", { id: "barbell_curl", supersetGroup: 2 }, { id: "tricep_pushdown", supersetGroup: 2 }] },
      { label: "Lower A", exercises: ["barbell_back_squat", "romanian_deadlift", "leg_press", "leg_curl", "calf_raise"] },
      { label: "Rest", exercises: [] },
      { label: "Upper B", exercises: [{ id: "incline_db_press", supersetGroup: 1 }, { id: "seated_cable_row", supersetGroup: 1 }, "dips", "face_pull", "reverse_fly", { id: "hammer_curl", supersetGroup: 2 }, { id: "overhead_tri_ext", supersetGroup: 2 }] },
      { label: "Lower B", exercises: ["romanian_deadlift", "bulgarian_split_squat", "hip_thrust", { id: "leg_extension", supersetGroup: 1 }, { id: "calf_raise", supersetGroup: 1 }] },
      { label: "Rest", exercises: [] },
      { label: "Rest", exercises: [] },
    ],
  },
  full_body: { name: "Full Body", shortName: "FB", description: "3-day full body. High frequency, ideal for beginners.", daysPerWeek: 3, cycleLength: 3, tags: ["hypertrophy", "beginner", "3-day"],
    weekTemplate: [
      { label: "Full Body A", exercises: ["barbell_back_squat", "barbell_bench_press", "barbell_row", "overhead_press", "barbell_curl", "calf_raise"] },
      { label: "Rest", exercises: [] },
      { label: "Full Body B", exercises: ["romanian_deadlift", "incline_db_press", "lat_pulldown", "cable_lateral_raise", "hammer_curl", "leg_curl"] },
      { label: "Rest", exercises: [] },
      { label: "Full Body C", exercises: ["bulgarian_split_squat", "dips", "seated_cable_row", "face_pull", "tricep_pushdown", "calf_raise"] },
      { label: "Rest", exercises: [] },
      { label: "Rest", exercises: [] },
    ],
  },
  bro_split: { name: "Bro Split", shortName: "Bro", description: "5-day bodypart split. One muscle group per day.", daysPerWeek: 5, cycleLength: 5, tags: ["hypertrophy", "intermediate-advanced", "5-day"],
    weekTemplate: [
      { label: "Chest", exercises: ["barbell_bench_press", "incline_db_press", "dumbbell_fly", "dips"] },
      { label: "Back", exercises: ["barbell_row", "pull_up", "lat_pulldown", "seated_cable_row"] },
      { label: "Shoulders", exercises: ["overhead_press", "cable_lateral_raise", "face_pull", "reverse_fly"] },
      { label: "Legs", exercises: ["barbell_back_squat", "romanian_deadlift", "leg_press", "leg_curl", "hip_thrust", "calf_raise"] },
      { label: "Arms", exercises: [{ id: "barbell_curl", supersetGroup: 1 }, { id: "tricep_pushdown", supersetGroup: 1 }, { id: "hammer_curl", supersetGroup: 2 }, { id: "overhead_tri_ext", supersetGroup: 2 }] },
      { label: "Rest", exercises: [] },
      { label: "Rest", exercises: [] },
    ],
  },
  custom: { name: "Custom", shortName: "Custom", description: "Build your own split from scratch.", daysPerWeek: 0, cycleLength: 0, tags: ["flexible"],
    weekTemplate: Array(7).fill(null).map(() => ({ label: "Rest", isRest: true, exercises: [] })),
  },
};
