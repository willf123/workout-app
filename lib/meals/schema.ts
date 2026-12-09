import { z } from "zod";
import { LIMITS, MAX_ITEMS } from "@/lib/ai/parse";
import { MEAL_TYPES } from "./time";

// What the client sends to the save action. The server re-checks everything:
// the review card's values came from the user and can be anything. Bounds
// match the CHECK constraints on meal_items.

/** Largest ai_raw the save action stores, as serialized JSON. */
export const MAX_AI_RAW_CHARS = 32_000;

export const SAVE_SOURCES = ["photo", "voice", "text", "manual"] as const;
export type SaveSource = (typeof SAVE_SOURCES)[number];

const round1 = (n: number) => Math.round(n * 10) / 10;
const amount = (max: number) => z.number().min(0).max(max).transform(round1);

export const savedItemSchema = z.object({
  name: z.string().trim().min(1).max(LIMITS.name),
  quantity_text: z.string().trim().max(LIMITS.quantity),
  kcal: amount(LIMITS.kcal),
  protein_g: amount(LIMITS.macro_g),
  carbs_g: amount(LIMITS.macro_g),
  fat_g: amount(LIMITS.macro_g),
  ai_confidence: z.number().min(0).max(1).nullable(),
});

export const saveMealSchema = z.object({
  meal_type: z.enum(MEAL_TYPES),
  source: z.enum(SAVE_SOURCES),
  items: z.array(savedItemSchema).min(1).max(MAX_ITEMS),
  /** A past diary day to log to (YYYY-MM-DD); today when absent. The server checks the range. */
  local_date: z.string().optional(),
  /** Gemini's original answer, kept for debugging estimates. Absent for manual meals. */
  ai_raw: z
    .unknown()
    .optional()
    .refine((v) => v === undefined || JSON.stringify(v).length <= MAX_AI_RAW_CHARS, "ai_raw is too large"),
});

export type SaveMealInput = z.input<typeof saveMealSchema>;
export type SaveMealPayload = z.output<typeof saveMealSchema>;

/** What the meal edit view sends: the meal type and the full new item list. */
export const updateMealSchema = z.object({
  meal_type: z.enum(MEAL_TYPES),
  items: z.array(savedItemSchema).min(1).max(MAX_ITEMS),
});
