// Built-in exercises, seeded into `exercises` with user_id null by the
// migration that tests/unit/exercise.test.ts generates from this file.
//
// METs: 2024 Adult Compendium of Physical Activities (pacompendium.com).
// The Compendium lists speed *ranges* ("6.0–6.3 mph"); each range becomes one
// table row at its midpoint, and met.ts interpolates between rows. Strength
// exercises carry no MET of their own: a strength session uses STRENGTH_MET.

import type { SpeedMet } from "./met";

export const MUSCLE_GROUPS = [
  "chest",
  "back",
  "shoulders",
  "biceps",
  "triceps",
  "legs",
  "glutes",
  "core",
  "full_body",
] as const;
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

export const MUSCLE_LABELS: Record<MuscleGroup, string> = {
  chest: "Chest",
  back: "Back",
  shoulders: "Shoulders",
  biceps: "Biceps",
  triceps: "Triceps",
  legs: "Legs",
  glutes: "Glutes",
  core: "Core",
  full_body: "Full body",
};

export type ExerciseKind = "strength" | "cardio";

export type CatalogExercise = {
  name: string;
  kind: ExerciseKind;
  muscle_group: MuscleGroup | null;
  /** Strength: null. Cardio: the MET when no speed is known. */
  met: number | null;
  met_by_speed: SpeedMet[] | null;
};

const KMH_PER_MPH = 1.609344;
const KMH_PER_YD_PER_MIN = (0.9144 * 60) / 1000;
const r2 = (n: number) => Math.round(n * 100) / 100;

const mph = (rows: [number, number][]): SpeedMet[] =>
  rows.map(([speed, met]) => ({ speed_kmh: r2(speed * KMH_PER_MPH), met }));
const ydPerMin = (rows: [number, number][]): SpeedMet[] =>
  rows.map(([speed, met]) => ({ speed_kmh: r2(speed * KMH_PER_YD_PER_MIN), met }));

// Running, codes 12xxx. [mph (range midpoint), MET]
const RUNNING = mph([
  [4.1, 6.5], // 4.0–4.2
  [4.55, 7.8], // 4.3–4.8
  [5.1, 8.5], // 5.0–5.2
  [5.65, 9.0], // 5.5–5.8
  [6.15, 9.3], // 6.0–6.3
  [6.7, 10.5],
  [7, 11.0],
  [7.5, 11.8],
  [8, 12.0],
  [8.6, 12.5],
  [9, 13.0],
  [9.45, 14.8], // 9.3–9.6
  [10, 14.8],
  [11, 16.8],
  [12, 18.5],
  [13, 19.8],
  [14, 23.0],
]);

// Walking, level firm surface, codes 17151–17231.
const WALKING = mph([
  [1.5, 2.3], // < 2.0, strolling
  [2.2, 2.8], // 2.0–2.4
  [2.5, 3.0],
  [3.1, 3.8], // 2.8–3.4
  [3.7, 4.8], // 3.5–3.9
  [4.2, 5.5], // 4.0–4.4
  [4.7, 7.0], // 4.5–4.9
  [5.25, 8.5], // 5.0–5.5
]);

// Walking, treadmill, 0% grade, codes 17340–17367.
const TREADMILL_WALK = mph([
  [0.5, 2.1], // < 1.0
  [1, 2.3],
  [1.55, 2.8], // 1.2–1.9
  [2.2, 3.0], // 2.0–2.4
  [2.7, 3.5], // 2.5–2.9
  [3.2, 3.8], // 3.0–3.4
  [3.7, 4.8], // 3.5–3.9
  [4.2, 5.8], // 4.0–4.4
  [4.7, 6.8], // 4.5–4.9
  [5.25, 8.3], // 5.0–5.5
]);

// Bicycling, codes 01018–01060.
const CYCLING = mph([
  [5.5, 3.5],
  [9.4, 5.8],
  [10.95, 6.8], // 10–11.9
  [12.95, 8.0], // 12–13.9
  [14.95, 10.0], // 14–15.9
  [17.5, 12.0], // 16–19
  [21, 16.8], // > 20
]);

// Swimming, crawl, codes 18290–18294 (yards per minute).
const FREESTYLE = ydPerMin([
  [37.5, 5.8], // 30–45
  [50, 8.0],
  [75, 10.5],
  [95, 14.5], // > 90
]);

const strength = (muscle: MuscleGroup, names: string[]): CatalogExercise[] =>
  names.map((name) => ({ name, kind: "strength", muscle_group: muscle, met: null, met_by_speed: null }));

const cardio = (name: string, met: number, table: SpeedMet[] | null = null): CatalogExercise => ({
  name,
  kind: "cardio",
  muscle_group: null,
  met,
  met_by_speed: table,
});

export const CATALOG: readonly CatalogExercise[] = [
  ...strength("chest", [
    "Bench press",
    "Incline bench press",
    "Decline bench press",
    "Dumbbell bench press",
    "Incline dumbbell press",
    "Dumbbell fly",
    "Cable crossover",
    "Machine chest press",
    "Push-up",
    "Chest dip",
  ]),
  ...strength("back", [
    "Deadlift",
    "Barbell row",
    "Dumbbell row",
    "T-bar row",
    "Seated cable row",
    "Lat pulldown",
    "Pull-up",
    "Chin-up",
    "Face pull",
    "Back extension",
  ]),
  ...strength("shoulders", [
    "Overhead press",
    "Dumbbell shoulder press",
    "Arnold press",
    "Lateral raise",
    "Front raise",
    "Rear delt fly",
    "Upright row",
    "Shrug",
  ]),
  ...strength("biceps", ["Barbell curl", "Dumbbell curl", "Hammer curl", "Preacher curl", "Cable curl"]),
  ...strength("triceps", [
    "Triceps pushdown",
    "Overhead triceps extension",
    "Skull crusher",
    "Close-grip bench press",
    "Bench dip",
  ]),
  ...strength("legs", [
    "Back squat",
    "Front squat",
    "Goblet squat",
    "Hack squat",
    "Leg press",
    "Romanian deadlift",
    "Lunge",
    "Bulgarian split squat",
    "Leg extension",
    "Leg curl",
    "Standing calf raise",
    "Seated calf raise",
  ]),
  ...strength("glutes", ["Hip thrust", "Glute bridge", "Cable kickback"]),
  ...strength("core", ["Plank", "Crunch", "Cable crunch", "Hanging leg raise", "Russian twist", "Ab wheel rollout"]),
  ...strength("full_body", ["Kettlebell swing", "Power clean", "Farmer's carry", "Burpee"]),

  // Cardio. The fixed MET is used when no speed is entered.
  cardio("Running", 10.5, RUNNING), // 12xxx self-selected pace
  cardio("Treadmill run", 10.5, RUNNING),
  cardio("Walking", 4.0, WALKING), // 17255 self-selected speed
  cardio("Treadmill walk", 4.0, TREADMILL_WALK),
  cardio("Hiking", 6.0), // 17080
  cardio("Cycling", 7.0, CYCLING), // 01014 general
  cardio("Stationary bike", 6.8), // 01200
  cardio("Spin class", 9.0), // 01270
  cardio("Rowing machine", 7.3), // 02070
  cardio("Elliptical", 5.0), // 02048 moderate
  cardio("Stair climber", 9.3), // 02065
  cardio("Jump rope", 11.0), // 02068
  cardio("Swimming (freestyle)", 5.8, FREESTYLE), // 18240 slow, recreational
  cardio("Swimming (breaststroke)", 5.3), // 18265
  cardio("Swimming (backstroke)", 4.8), // 18255
  cardio("HIIT", 7.0), // 02210 moderate
  cardio("Aerobics class", 7.3), // 02000
  cardio("Zumba", 6.5), // 02310
  cardio("Yoga", 2.3), // 02150 Hatha
  cardio("Pilates", 2.8), // 02105
];

/** The custom-cardio intensity choices, as Compendium-style METs. */
export const CUSTOM_CARDIO_METS = [
  { label: "Light", met: 3.5 },
  { label: "Moderate", met: 5.0 },
  { label: "Vigorous", met: 8.0 },
] as const;

const sqlString = (s: string) => `'${s.replace(/'/g, "''")}'`;
const sqlNum = (n: number | null) => (n == null ? "null" : n.toFixed(1));

/** The seed migration's SQL, generated so it can't drift from CATALOG. */
export function catalogSeedSql(catalog: readonly CatalogExercise[] = CATALOG): string {
  const rows = catalog.map((e) => {
    const table = e.met_by_speed ? `${sqlString(JSON.stringify(e.met_by_speed))}::jsonb` : "null";
    const muscle = e.muscle_group ? sqlString(e.muscle_group) : "null";
    return `  (null, ${sqlString(e.name)}, ${sqlString(e.kind)}, ${muscle}, ${sqlNum(e.met)}, ${table})`;
  });
  return [
    "-- Built-in exercises (user_id null): readable by every signed-in user,",
    "-- writable by no client (see the exercises policies).",
    "-- GENERATED from lib/exercise/catalog.ts by tests/unit/exercise.test.ts.",
    "-- Edit the catalog and run `npx vitest run tests/unit/exercise.test.ts -u`;",
    "-- once this migration is applied, put later catalog changes in a new one.",
    "insert into public.exercises (user_id, name, kind, muscle_group, met, met_by_speed) values",
    rows.join(",\n"),
    "on conflict do nothing;",
    "",
  ].join("\n");
}
