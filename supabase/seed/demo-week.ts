import { addDays } from "@/lib/meals/dates";
import type { MealType } from "@/lib/meals/time";

// The guest demo's sample data: a complete profile (so onboarding is skipped)
// and a week of meals and weigh-ins ending today. Pure and deterministic, so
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

/**
 * A 32-year-old woman, 168 cm, moderately active, losing weight. Targets are
 * Mifflin-St Jeor (about 2,180 kcal maintenance) minus about 500, split
 * 120 g protein, 60 g fat (about 30%) and 170 g carbs.
 */
export const DEMO_PROFILE = {
  gender: "female",
  formula_sex: "female",
  height_cm: 168,
  activity_level: "moderate",
  goal: "lose",
  target_kcal: 1700,
  target_protein_g: 120,
  target_carbs_g: 170,
  target_fat_g: 60,
  targets_overridden: false,
} as const;

export const DEMO_AGE = 32;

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
    [ai("Spaghetti with turkey meatballs", "1.5 cups", 560, 34, 62, 18, 0.6), ai("Side salad", "1 cup", 70, 1.5, 6, 4.5, 0.55)],
  ],
  snack: [
    [ai("Almonds", "1/2 oz", 82, 3, 3, 7)],
    [ai("Protein bar", "1 bar", 190, 20, 22, 5)],
    [ai("Cottage cheese", "1/2 cup", 90, 12, 5, 2.5), ai("Strawberries", "1 cup", 50, 1, 12, 0.5)],
  ],
};

/**
 * Local hour after which today's meal is filled in, so today looks "in
 * progress" whenever someone opens the demo, and never shows a meal that
 * hasn't happened yet.
 */
const TODAY_AFTER_HOUR: Record<MealType, number> = { breakfast: 6, lunch: 12, snack: 15.5, dinner: 19 };

/** Weigh-ins drift down about 0.1 kg a day, with a little day-to-day noise. */
const WEIGHT_START_KG = 68.9;
const WEIGHT_NOISE = [0, 0.2, -0.1, 0.1, -0.2, 0.1, 0];

export function demoWeek(today: string, hour: number): { meals: DemoMeal[]; weights: DemoWeight[] } {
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
      weights.push({ local_date: date, weight_kg: Math.round((WEIGHT_START_KG - i * 0.1 + WEIGHT_NOISE[i]) * 10) / 10 });
    }
  }
  return { meals, weights };
}

/** Birth year that makes the sample profile DEMO_AGE today. */
export function demoBirthYear(today: string): number {
  return Number(today.slice(0, 4)) - DEMO_AGE;
}
