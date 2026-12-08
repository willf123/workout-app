import { LIMITS, MAX_ITEMS, type FoodItem } from "@/lib/ai/parse";

// The editable rows behind the review card and the manual form. Inputs hold
// strings so a field can be empty or half-typed; checkDrafts() turns them into
// FoodItems once the user saves. Pure, so it's unit-tested.

export type DraftItem = {
  /** Stable React key; not saved. */
  key: string;
  name: string;
  quantity_text: string;
  kcal: string;
  protein_g: string;
  carbs_g: string;
  fat_g: string;
  /** Kept from the AI estimate; null for rows the user typed. */
  ai_confidence: number | null;
};

export type NumberField = "kcal" | "protein_g" | "carbs_g" | "fat_g";
export type DraftErrors = Partial<Record<"name" | NumberField, string>>;

export type DraftCheck =
  | { ok: true; items: FoodItem[] }
  | { ok: false; errors: Record<string, DraftErrors>; message: string };

export { MAX_ITEMS };

/** Below this AI confidence a row is flagged for the user to double-check. */
export const LOW_CONFIDENCE = 0.5;

export function draftFromItem(item: FoodItem, key: string): DraftItem {
  return {
    key,
    name: item.name,
    quantity_text: item.quantity_text,
    kcal: String(item.kcal),
    protein_g: String(item.protein_g),
    carbs_g: String(item.carbs_g),
    fat_g: String(item.fat_g),
    ai_confidence: item.ai_confidence,
  };
}

export function blankDraft(key: string): DraftItem {
  return {
    key,
    name: "",
    quantity_text: "",
    kcal: "",
    protein_g: "",
    carbs_g: "",
    fat_g: "",
    ai_confidence: null,
  };
}

/**
 * Reads a number field: "" -> null, accepts a comma as the decimal mark
 * ("12,5"), returns NaN for anything else so the caller can flag it.
 */
export function readNumber(value: string): number | null {
  const s = value.trim().replace(",", ".");
  if (s === "") return null;
  return /^\d*\.?\d+$|^\d+\.$/.test(s) ? Number(s) : NaN;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

const NUMBER_LABELS: Record<NumberField, string> = {
  kcal: "Calories",
  protein_g: "Protein",
  carbs_g: "Carbs",
  fat_g: "Fat",
};

/** A row the user left completely empty (e.g. an unused "Add item" row). */
export function isEmptyDraft(d: DraftItem): boolean {
  return [d.name, d.quantity_text, d.kcal, d.protein_g, d.carbs_g, d.fat_g].every((v) => v.trim() === "");
}

/**
 * Validates the rows for saving. Empty rows are skipped. A row needs a name
 * and calories; macros default to 0. Ranges match the meal_items constraints.
 */
export function checkDrafts(drafts: DraftItem[]): DraftCheck {
  const rows = drafts.filter((d) => !isEmptyDraft(d));
  if (rows.length === 0) {
    return { ok: false, errors: {}, message: "Add at least one item." };
  }
  if (rows.length > MAX_ITEMS) {
    return { ok: false, errors: {}, message: `A meal can have at most ${MAX_ITEMS} items.` };
  }

  const errors: Record<string, DraftErrors> = {};
  const items: FoodItem[] = [];

  for (const d of rows) {
    const e: DraftErrors = {};
    const name = d.name.trim();
    if (!name) e.name = "Name the food";
    else if (name.length > LIMITS.name) e.name = `Keep it under ${LIMITS.name} characters`;

    const values = {} as Record<NumberField, number>;
    for (const field of ["kcal", "protein_g", "carbs_g", "fat_g"] as const) {
      const n = readNumber(d[field]);
      const max = field === "kcal" ? LIMITS.kcal : LIMITS.macro_g;
      if (n === null) {
        if (field === "kcal") e.kcal = "Enter calories";
        values[field] = 0;
      } else if (Number.isNaN(n)) {
        e[field] = `${NUMBER_LABELS[field]} must be a number`;
      } else if (n > max) {
        e[field] = `${NUMBER_LABELS[field]} can't be over ${max}`;
      } else {
        values[field] = round1(n);
      }
    }

    if (Object.keys(e).length > 0) {
      errors[d.key] = e;
      continue;
    }
    items.push({
      name,
      quantity_text: d.quantity_text.trim().slice(0, LIMITS.quantity),
      ...values,
      ai_confidence: d.ai_confidence,
    });
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors, message: "Fix the highlighted fields." };
  }
  return { ok: true, items };
}

export type Totals = { kcal: number; protein_g: number; carbs_g: number; fat_g: number };

/** Running totals for the card footer. Blank or invalid fields count as 0. */
export function draftTotals(drafts: DraftItem[]): Totals {
  const sum = (field: NumberField) =>
    round1(
      drafts.reduce((acc, d) => {
        const n = readNumber(d[field]);
        return acc + (n === null || Number.isNaN(n) ? 0 : n);
      }, 0),
    );
  return { kcal: Math.round(sum("kcal")), protein_g: sum("protein_g"), carbs_g: sum("carbs_g"), fat_g: sum("fat_g") };
}
