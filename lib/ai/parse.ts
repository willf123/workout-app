import { z } from "zod";

// Turns Gemini's food-analysis output into items the review card can trust.
//
// Gemini returns JSON that matches ANALYZE_RESPONSE_SCHEMA, but the API only
// guarantees the shape, not sensible values, and a photo can contain text
// trying to steer the model. So every value is checked and clamped here, on
// the server, before it reaches the client. Pure: no I/O.

export const MAX_ITEMS = 15;
export const LIMITS = {
  kcal: 3000, // per item
  macro_g: 500, // protein, carbs or fat per item
  name: 200,
  quantity: 100,
} as const;

/**
 * The JSON Schema sent to Gemini as responseJsonSchema. It's kept flat and
 * free of numeric bounds: Google compiles it into a decoding grammar, bounds
 * add states, and we clamp in code anyway.
 */
export const ANALYZE_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    is_food: {
      type: "boolean",
      description: "True if the input shows or describes food or drink someone ate.",
    },
    items: {
      type: "array",
      description: "One entry per distinct food or drink. Empty when is_food is false.",
      items: {
        type: "object",
        properties: {
          name: { type: "string", description: "Short food name, e.g. 'Grilled chicken breast'." },
          quantity: { type: "string", description: "Estimated portion, e.g. '150 g' or '1 cup'." },
          kcal: { type: "number", description: "Estimated calories for this portion." },
          protein_g: { type: "number", description: "Grams of protein for this portion." },
          carbs_g: { type: "number", description: "Grams of carbohydrate for this portion." },
          fat_g: { type: "number", description: "Grams of fat for this portion." },
          confidence: {
            type: "number",
            description: "How sure you are of this estimate, from 0 (guess) to 1 (certain).",
          },
        },
        required: ["name", "quantity", "kcal", "protein_g", "carbs_g", "fat_g", "confidence"],
      },
    },
  },
  required: ["is_food", "items"],
} as const;

/** One food item as the review card and the meal_items table see it. */
export type FoodItem = {
  name: string;
  quantity_text: string;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  ai_confidence: number | null;
};

export type ParseResult =
  | { ok: true; items: FoodItem[]; dropped: number }
  | { ok: false; reason: "no_food" | "invalid" };

// Lenient on purpose: accept numbers sent as strings and missing optional
// fields, then decide item by item what to keep.
const rawItem = z.object({
  name: z.unknown(),
  quantity: z.unknown().optional(),
  kcal: z.unknown(),
  protein_g: z.unknown().optional(),
  carbs_g: z.unknown().optional(),
  fat_g: z.unknown().optional(),
  confidence: z.unknown().optional(),
});

const rawResponse = z.object({
  is_food: z.unknown().optional(),
  items: z.array(z.unknown()).optional(),
});

const round1 = (n: number) => Math.round(n * 10) / 10;

/** A finite number from a number or numeric string, else null. */
function toNumber(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v.trim().replace(/,/g, ""));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

const clamp = (n: number, max: number) => Math.min(Math.max(n, 0), max);

/** Collapses whitespace, strips control characters and trims to a length. */
function cleanText(v: unknown, max: number): string {
  if (typeof v !== "string") return "";
  return v
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max)
    .trim();
}

function toItem(raw: unknown): FoodItem | null {
  const parsed = rawItem.safeParse(raw);
  if (!parsed.success) return null;
  const r = parsed.data;

  const name = cleanText(r.name, LIMITS.name);
  const kcal = toNumber(r.kcal);
  if (!name || kcal === null) return null;

  const macro = (v: unknown) => round1(clamp(toNumber(v) ?? 0, LIMITS.macro_g));
  const confidence = toNumber(r.confidence);

  return {
    name,
    quantity_text: cleanText(r.quantity, LIMITS.quantity),
    kcal: round1(clamp(kcal, LIMITS.kcal)),
    protein_g: macro(r.protein_g),
    carbs_g: macro(r.carbs_g),
    fat_g: macro(r.fat_g),
    ai_confidence: confidence === null ? null : Math.round(clamp(confidence, 1) * 100) / 100,
  };
}

/**
 * Validates and clamps Gemini's analysis. Accepts the raw response text or an
 * already-parsed object.
 */
export function parseAnalysis(input: unknown): ParseResult {
  let value = input;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return { ok: false, reason: "invalid" };
    }
  }

  const parsed = rawResponse.safeParse(value);
  if (!parsed.success) return { ok: false, reason: "invalid" };
  const { is_food, items: rawItems = [] } = parsed.data;

  if (is_food === false) return { ok: false, reason: "no_food" };

  const kept: FoodItem[] = [];
  for (const raw of rawItems) {
    const item = toItem(raw);
    if (item) kept.push(item);
  }
  const items = kept.slice(0, MAX_ITEMS);
  const dropped = rawItems.length - items.length;

  if (items.length === 0) {
    // Nothing usable. If the model gave items but none parsed, that's a bad
    // response rather than "no food".
    return { ok: false, reason: rawItems.length > 0 ? "invalid" : "no_food" };
  }
  return { ok: true, items, dropped };
}
