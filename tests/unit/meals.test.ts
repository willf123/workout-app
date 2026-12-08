import { describe, expect, it } from "vitest";
import { fitWithin } from "@/lib/image/fit";
import {
  blankDraft,
  checkDrafts,
  draftFromItem,
  draftTotals,
  readNumber,
  type DraftItem,
} from "@/lib/meals/draft";
import { saveMealSchema } from "@/lib/meals/schema";
import { defaultMealType, localDateIn, localHourIn } from "@/lib/meals/time";

const row = (over: Partial<DraftItem> = {}): DraftItem => ({
  ...blankDraft(over.key ?? "k"),
  name: "Rice",
  kcal: "200",
  ...over,
});

describe("fitWithin", () => {
  it("scales the longer side down to the max", () => {
    expect(fitWithin(4032, 3024, 1024)).toEqual({ width: 1024, height: 768 });
    expect(fitWithin(3024, 4032, 1024)).toEqual({ width: 768, height: 1024 });
  });
  it("never scales up", () => {
    expect(fitWithin(800, 600, 1024)).toEqual({ width: 800, height: 600 });
  });
  it("keeps very thin images at least 1 px", () => {
    expect(fitWithin(10_000, 2, 1024)).toEqual({ width: 1024, height: 1 });
  });
  it("rejects empty images", () => {
    expect(() => fitWithin(0, 100)).toThrow(RangeError);
  });
});

describe("local time", () => {
  // 2026-12-08 03:30 UTC is still Dec 7 in New York (UTC-5) and Dec 8 in Tokyo.
  const now = new Date("2026-12-08T03:30:00Z");

  it("dates meals in the user's timezone, not UTC", () => {
    expect(localDateIn("America/New_York", now)).toBe("2026-12-07");
    expect(localDateIn("Asia/Tokyo", now)).toBe("2026-12-08");
  });
  it("falls back to New York for an unknown zone", () => {
    expect(localDateIn("Not/AZone", now)).toBe("2026-12-07");
  });
  it("reads the local hour with minutes", () => {
    expect(localHourIn("America/New_York", now)).toBe(22.5);
  });
  it("picks a meal type for the time of day", () => {
    expect(defaultMealType(7)).toBe("breakfast");
    expect(defaultMealType(12.5)).toBe("lunch");
    expect(defaultMealType(16)).toBe("snack");
    expect(defaultMealType(19)).toBe("dinner");
    expect(defaultMealType(23)).toBe("snack");
    expect(defaultMealType(2)).toBe("snack");
  });
});

describe("readNumber", () => {
  it("reads plain and comma decimals", () => {
    expect(readNumber("12")).toBe(12);
    expect(readNumber(" 12.5 ")).toBe(12.5);
    expect(readNumber("12,5")).toBe(12.5);
    expect(readNumber(".5")).toBe(0.5);
  });
  it("returns null for blank and NaN for junk", () => {
    expect(readNumber("")).toBeNull();
    expect(readNumber("  ")).toBeNull();
    expect(readNumber("abc")).toBeNaN();
    expect(readNumber("-5")).toBeNaN();
    expect(readNumber("1e3")).toBeNaN();
  });
});

describe("checkDrafts", () => {
  it("turns valid rows into items, defaulting macros to 0", () => {
    const result = checkDrafts([row({ protein_g: "4.26" })]);
    expect(result).toEqual({
      ok: true,
      items: [
        { name: "Rice", quantity_text: "", kcal: 200, protein_g: 4.3, carbs_g: 0, fat_g: 0, ai_confidence: null },
      ],
    });
  });

  it("skips rows left completely empty", () => {
    const result = checkDrafts([row(), blankDraft("empty")]);
    expect(result.ok && result.items).toHaveLength(1);
  });

  it("needs at least one item", () => {
    expect(checkDrafts([blankDraft("a")])).toMatchObject({ ok: false, message: "Add at least one item." });
  });

  it("flags a missing name, missing calories and bad numbers per row", () => {
    const result = checkDrafts([
      row({ key: "a", name: " " }),
      row({ key: "b", kcal: "" }),
      row({ key: "c", fat_g: "lots" }),
      row({ key: "d", kcal: "3001" }),
    ]);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.a).toEqual({ name: "Name the food" });
    expect(result.errors.b).toEqual({ kcal: "Enter calories" });
    expect(result.errors.c).toEqual({ fat_g: "Fat must be a number" });
    expect(result.errors.d).toEqual({ kcal: "Calories can't be over 3000" });
  });

  it("keeps the AI confidence of an edited row", () => {
    const draft = draftFromItem(
      { name: "Toast", quantity_text: "1 slice", kcal: 75, protein_g: 2.5, carbs_g: 13, fat_g: 1, ai_confidence: 0.4 },
      "t",
    );
    const result = checkDrafts([{ ...draft, kcal: "90" }]);
    expect(result.ok && result.items[0]).toMatchObject({ kcal: 90, ai_confidence: 0.4 });
  });
});

describe("draftTotals", () => {
  it("adds up rows and ignores blank or invalid fields", () => {
    expect(
      draftTotals([
        row({ kcal: "200.4", protein_g: "4.1" }),
        row({ kcal: "150", protein_g: "x", fat_g: "2,5" }),
        blankDraft("z"),
      ]),
    ).toEqual({ kcal: 350, protein_g: 4.1, carbs_g: 0, fat_g: 2.5 });
  });
});

describe("saveMealSchema", () => {
  const item = { name: " Rice ", quantity_text: "1 cup", kcal: 205.06, protein_g: 4, carbs_g: 45, fat_g: 0.4, ai_confidence: 0.8 };

  it("accepts a valid meal, trimming and rounding", () => {
    const parsed = saveMealSchema.parse({ meal_type: "lunch", source: "photo", items: [item], ai_raw: { is_food: true } });
    expect(parsed.items[0]).toMatchObject({ name: "Rice", kcal: 205.1 });
  });

  it("rejects values the database would reject", () => {
    const bad = (over: object) =>
      saveMealSchema.safeParse({ meal_type: "lunch", source: "manual", items: [{ ...item, ...over }] }).success;
    expect(bad({ kcal: 3001 })).toBe(false);
    expect(bad({ kcal: -1 })).toBe(false);
    expect(bad({ protein_g: 501 })).toBe(false);
    expect(bad({ name: "  " })).toBe(false);
    expect(bad({ ai_confidence: 2 })).toBe(false);
  });

  it("rejects unknown meal types and sources, empty meals and huge ai_raw", () => {
    const base = { meal_type: "lunch", source: "manual", items: [item] };
    expect(saveMealSchema.safeParse({ ...base, meal_type: "brunch" }).success).toBe(false);
    expect(saveMealSchema.safeParse({ ...base, source: "favorite" }).success).toBe(false);
    expect(saveMealSchema.safeParse({ ...base, items: [] }).success).toBe(false);
    expect(saveMealSchema.safeParse({ ...base, ai_raw: "x".repeat(40_000) }).success).toBe(false);
  });
});
