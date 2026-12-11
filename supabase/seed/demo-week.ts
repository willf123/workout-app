import { award, initialProgress, type Progress, type XpEvent } from "@/lib/gamification/engine";
import { CATALOG } from "@/lib/exercise/catalog";
import { computeCardio } from "@/lib/exercise/logging";
import { strengthKcal } from "@/lib/exercise/session";
import { liftToKg } from "@/lib/exercise/units";
import { addDays } from "@/lib/meals/dates";
import { calculateTargets } from "@/lib/nutrition/tdee";
import type { MealType } from "@/lib/meals/time";
import type { Units } from "@/lib/units";

// The guest demo's sample data: a complete profile (so onboarding is skipped)
// and a week of meals, weigh-ins and workouts ending today. Pure and deterministic, so
// it's unit-tested; the demo action inserts the result with is_sample = true.

export const DEMO_DAYS = 7;

type Item = {
  name: string;
  quantity_text: string;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  ai_confidence: number | null;
};
type Source = "text" | "manual";

export type DemoMeal = { local_date: string; meal_type: MealType; source: Source; items: Item[] };
export type DemoWeight = { local_date: string; weight_kg: number };
export type DemoSet = { exercise: string; position: number; set_no: number; reps: number; weight_kg: number };
export type DemoCardio = {
  exercise: string;
  duration_min: number;
  distance_km: number | null;
  speed_kmh: number | null;
  kcal_burned: number;
};
/** A finished workout: strength sets, or one cardio entry (as the app logs cardio). */
export type DemoWorkout = {
  local_date: string;
  days_ago: number;
  duration_min: number;
  /** The strength estimate; null for cardio, whose calories sit on the entry. */
  kcal_burned: number | null;
  sets: DemoSet[];
  cardio: DemoCardio | null;
};

/** Weigh-ins drift down about 0.1 kg a day, with a little day-to-day noise. */
const WEIGHT_START_KG = 68.9;
const WEIGHT_NOISE = [0, 0.2, -0.1, 0.1, -0.2, 0.1, 0];
const demoWeight = (i: number) => Math.round((WEIGHT_START_KG - i * 0.1 + WEIGHT_NOISE[i]) * 10) / 10;

export const DEMO_AGE = 32;

/**
 * A 32-year-old woman, 168 cm, moderately active, losing weight. Targets come
 * from the same calculator as onboarding, at today's sample weight, so saving
 * Settings without changes leaves them where they are.
 */
const DEMO_TARGETS = calculateTargets({
  formula: "female",
  age: DEMO_AGE,
  heightCm: 168,
  weightKg: demoWeight(DEMO_DAYS - 1),
  activity: "moderate",
  goal: "lose",
});

export const DEMO_PROFILE = {
  gender: "female",
  formula_sex: "female",
  height_cm: 168,
  activity_level: "moderate",
  goal: "lose",
  target_kcal: DEMO_TARGETS.kcal,
  target_protein_g: DEMO_TARGETS.protein_g,
  target_carbs_g: DEMO_TARGETS.carbs_g,
  target_fat_g: DEMO_TARGETS.fat_g,
  targets_overridden: false,
} as const;

const ai = (name: string, qty: string, kcal: number, p: number, c: number, f: number, conf = 0.8): Item => ({
  name,
  quantity_text: qty,
  kcal,
  protein_g: p,
  carbs_g: c,
  fat_g: f,
  ai_confidence: conf,
});

// A few realistic options per meal; each day picks one by its index.
const MENU: Record<MealType, Item[][]> = {
  breakfast: [
    [ai("Greek yogurt, 2%", "200 g", 146, 20, 8, 4), ai("Blueberries", "1/2 cup", 42, 0.5, 11, 0.2), ai("Granola", "30 g", 135, 3, 19, 5)],
    [ai("Oatmeal", "1 cup cooked", 166, 6, 28, 3.6), ai("Banana", "1 medium", 105, 1.3, 27, 0.4), ai("Peanut butter", "1 tbsp", 94, 4, 3, 8)],
    [ai("Scrambled eggs", "2 large", 160, 12, 2, 11), ai("Whole-grain toast", "1 slice", 80, 4, 14, 1), ai("Flat white", "8 oz", 110, 6, 9, 6)],
  ],
  lunch: [
    [ai("Grilled chicken salad", "1 bowl", 380, 38, 14, 18, 0.7), ai("Sourdough roll", "1 small", 120, 4, 23, 1)],
    [ai("Turkey wrap", "1 wrap", 400, 30, 38, 13, 0.75), ai("Apple", "1 medium", 95, 0.5, 25, 0.3)],
    [ai("Lentil soup", "1.5 cups", 270, 18, 40, 4), ai("Whole-grain crackers", "6 crackers", 120, 3, 20, 3.5)],
  ],
  dinner: [
    [ai("Baked salmon", "150 g", 310, 34, 0, 19), ai("Brown rice", "3/4 cup", 165, 3.8, 34, 1.3), ai("Roasted broccoli", "1 cup", 55, 3.7, 11, 0.6)],
    [ai("Chicken stir-fry", "1.5 cups", 420, 35, 22, 20, 0.65), ai("Jasmine rice", "3/4 cup", 155, 3, 34, 0.3)],
    [ai("Spaghetti with turkey meatballs", "1.5 cups", 560, 34, 62, 18, 0.6), ai("Side salad, light dressing", "1 cup", 50, 1.5, 6, 2.5, 0.55)],
  ],
  snack: [
    [ai("Almonds", "1/2 oz", 82, 3, 3, 7)],
    [ai("Protein bar", "1 bar", 180, 20, 22, 4)],
    [ai("Cottage cheese", "1/2 cup", 90, 12, 5, 2.5), ai("Strawberries", "1 cup", 50, 1, 12, 0.5)],
  ],
};

/**
 * Local hour after which today's meal is filled in, so today looks "in
 * progress" whenever someone opens the demo, and never shows a meal that
 * hasn't happened yet.
 */
const TODAY_AFTER_HOUR: Record<MealType, number> = { breakfast: 6, lunch: 12, snack: 15.5, dinner: 19 };

/** Weights in both units, so the demo shows plate-friendly numbers either way. */
type Lift = [exercise: string, sets: number, reps: number, kg: number, lb: number];
type Plan =
  | { daysAgo: number; minutes: number; lifts: Lift[] }
  | { daysAgo: number; minutes: number; cardio: string; distanceKm: number; afterHour?: number };

/**
 * Two full-body sessions, a run and today's morning walk. Back squat repeats,
 * so a new session in the demo pre-fills it from yesterday.
 */
const WORKOUT_PLAN: Plan[] = [
  {
    daysAgo: 5,
    minutes: 50,
    lifts: [
      ["Bench press", 3, 8, 40, 90],
      ["Barbell row", 3, 10, 35, 75],
      ["Back squat", 3, 8, 45, 100],
    ],
  },
  { daysAgo: 3, minutes: 32, cardio: "Running", distanceKm: 5 },
  {
    daysAgo: 1,
    minutes: 55,
    lifts: [
      ["Back squat", 4, 6, 50, 110],
      ["Romanian deadlift", 3, 10, 40, 90],
      ["Overhead press", 3, 8, 25, 55],
      ["Lat pulldown", 3, 10, 35, 80],
    ],
  },
  { daysAgo: 0, minutes: 30, cardio: "Walking", distanceKm: 2.5, afterHour: 8 },
];

function catalogExercise(name: string) {
  const exercise = CATALOG.find((e) => e.name === name);
  if (!exercise) throw new Error(`Demo exercise not in the catalog: ${name}`);
  return exercise;
}

function demoWorkouts(today: string, hour: number, units: Units): DemoWorkout[] {
  const workouts: DemoWorkout[] = [];
  for (const plan of WORKOUT_PLAN) {
    const weightKg = demoWeight(DEMO_DAYS - 1 - plan.daysAgo);
    const base = { local_date: addDays(today, -plan.daysAgo), days_ago: plan.daysAgo, duration_min: plan.minutes };
    if ("lifts" in plan) {
      const sets = plan.lifts.flatMap(([exercise, count, reps, kg, lb], position) => {
        const weight_kg = units === "imperial" ? liftToKg(lb, "imperial") : kg;
        return Array.from({ length: count }, (_, i) => ({ exercise, position, set_no: i + 1, reps, weight_kg }));
      });
      workouts.push({ ...base, kcal_burned: strengthKcal(weightKg, plan.minutes), sets, cardio: null });
    } else {
      if (plan.daysAgo === 0 && hour < (plan.afterHour ?? 0)) continue;
      const exercise = catalogExercise(plan.cardio);
      const r = computeCardio(exercise, { durationMin: plan.minutes, distanceKm: plan.distanceKm, speedKmh: null }, weightKg);
      if (!r) throw new Error(`Demo cardio doesn't solve: ${plan.cardio}`);
      workouts.push({
        ...base,
        kcal_burned: null,
        sets: [],
        cardio: {
          exercise: exercise.name,
          duration_min: plan.minutes,
          distance_km: r.distanceKm,
          speed_kmh: r.speedKmh,
          kcal_burned: r.kcal,
        },
      });
    }
  }
  for (const w of workouts) for (const s of w.sets) catalogExercise(s.exercise);
  return workouts;
}

export function demoWeek(
  today: string,
  hour: number,
  units: Units = "metric",
): { meals: DemoMeal[]; weights: DemoWeight[]; workouts: DemoWorkout[] } {
  const meals: DemoMeal[] = [];
  const weights: DemoWeight[] = [];

  for (let i = 0; i < DEMO_DAYS; i++) {
    const daysAgo = DEMO_DAYS - 1 - i;
    const date = addDays(today, -daysAgo);
    const isToday = daysAgo === 0;

    for (const type of ["breakfast", "lunch", "snack", "dinner"] as const) {
      if (isToday && hour < TODAY_AFTER_HOUR[type]) continue;
      // Skip the snack every third day so days differ in shape.
      if (type === "snack" && i % 3 === 1) continue;
      const options = MENU[type];
      const items = options[(i + type.length) % options.length];
      // Every other lunch was typed in by hand, the rest came from the AI.
      const source: Source = type === "lunch" && i % 2 === 0 ? "manual" : "text";
      meals.push({
        local_date: date,
        meal_type: type,
        source,
        items: source === "manual" ? items.map((it) => ({ ...it, ai_confidence: null })) : items,
      });
    }

    // No weigh-in on day 2 or 5: people skip days.
    if (i !== 2 && i !== 5) {
      weights.push({ local_date: date, weight_kg: demoWeight(i) });
    }
  }
  return { meals, weights, workouts: demoWorkouts(today, hour, units) };
}

/** Birth year that makes the sample profile DEMO_AGE today. */
export function demoBirthYear(today: string): number {
  return Number(today.slice(0, 4)) - DEMO_AGE;
}

/** When each sample event "happened", in local hours, for replaying the week. */
const EVENT_HOUR = { breakfast: 8, lunch: 12.5, snack: 15.5, dinner: 19, weigh_in: 7.25, strength: 18, cardio: 7.5 } as const;

/**
 * The guest's progress, earned by replaying the sample week through the same
 * engine as real logs, in order. The demo shows a live streak, a level and a
 * few badges that match the diary. Today only has what has already happened.
 */
export function demoProgress(week: ReturnType<typeof demoWeek>): Progress {
  type Timed = { day: string; hour: number; event: XpEvent };
  const events: Timed[] = [
    ...week.meals.map((m) => ({ day: m.local_date, hour: EVENT_HOUR[m.meal_type], event: { kind: "meal" } as const })),
    ...week.weights.map((w) => ({ day: w.local_date, hour: EVENT_HOUR.weigh_in, event: { kind: "weigh_in" } as const })),
    ...week.workouts.map((w) => ({
      day: w.local_date,
      hour: w.cardio ? EVENT_HOUR.cardio : EVENT_HOUR.strength,
      event: { kind: "workout" } as const,
    })),
  ].sort((a, b) => a.day.localeCompare(b.day) || a.hour - b.hour);

  let progress = initialProgress;
  for (const { day, hour, event } of events) {
    // Approximate instants (badges store when they unlocked); days and hours are what count.
    const now = new Date(Date.parse(`${day}T00:00:00Z`) + hour * 3_600_000);
    progress = award(progress, event, { now, today: day, hour }).next;
  }
  return progress;
}
