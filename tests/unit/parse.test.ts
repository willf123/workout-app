import { describe, expect, it } from "vitest";
import { LIMITS, MAX_ITEMS, parseAnalysis } from "@/lib/ai/parse";

const item = (over: Record<string, unknown> = {}) => ({
  name: "Grilled chicken breast",
  quantity: "150 g",
  kcal: 248,
  protein_g: 46.5,
  carbs_g: 0,
  fat_g: 5.4,
  confidence: 0.8,
  ...over,
});

describe("parseAnalysis", () => {
  it("accepts a well-formed response", () => {
    const result = parseAnalysis({ is_food: true, items: [item()] });
    expect(result).toEqual({
      ok: true,
      dropped: 0,
      items: [
        {
          name: "Grilled chicken breast",
          quantity_text: "150 g",
          kcal: 248,
          protein_g: 46.5,
          carbs_g: 0,
          fat_g: 5.4,
          ai_confidence: 0.8,
        },
      ],
    });
  });

  it("parses the raw JSON text Gemini returns", () => {
    const result = parseAnalysis(JSON.stringify({ is_food: true, items: [item()] }));
    expect(result.ok).toBe(true);
  });

  it("reports malformed JSON as invalid", () => {
    expect(parseAnalysis("{not json")).toEqual({ ok: false, reason: "invalid" });
    expect(parseAnalysis("[1,2,3]")).toEqual({ ok: false, reason: "invalid" });
    expect(parseAnalysis(null)).toEqual({ ok: false, reason: "invalid" });
  });

  describe("no food", () => {
    it("trusts is_food: false", () => {
      expect(parseAnalysis({ is_food: false, items: [] })).toEqual({ ok: false, reason: "no_food" });
    });

    it("ignores items when is_food is false", () => {
      expect(parseAnalysis({ is_food: false, items: [item()] })).toEqual({
        ok: false,
        reason: "no_food",
      });
    });

    it("treats an empty item list as no food", () => {
      expect(parseAnalysis({ is_food: true, items: [] })).toEqual({ ok: false, reason: "no_food" });
      expect(parseAnalysis({ is_food: true })).toEqual({ ok: false, reason: "no_food" });
    });

    it("treats items that all fail validation as invalid, not no food", () => {
      expect(parseAnalysis({ is_food: true, items: [{ kcal: 100 }, "junk"] })).toEqual({
        ok: false,
        reason: "invalid",
      });
    });
  });

  describe("clamping", () => {
    it("caps calories at 3000 per item and floors negatives at 0", () => {
      const result = parseAnalysis({
        is_food: true,
        items: [item({ kcal: 99_999 }), item({ name: "Water", kcal: -50 })],
      });
      expect(result.ok && result.items.map((i) => i.kcal)).toEqual([LIMITS.kcal, 0]);
    });

    it("caps each macro at 500 g", () => {
      const result = parseAnalysis({
        is_food: true,
        items: [item({ protein_g: 10_000, carbs_g: -3, fat_g: 501 })],
      });
      expect(result.ok && result.items[0]).toMatchObject({ protein_g: 500, carbs_g: 0, fat_g: 500 });
    });

    it("keeps confidence between 0 and 1", () => {
      const hi = parseAnalysis({ is_food: true, items: [item({ confidence: 7 })] });
      const lo = parseAnalysis({ is_food: true, items: [item({ confidence: -1 })] });
      expect(hi.ok && hi.items[0].ai_confidence).toBe(1);
      expect(lo.ok && lo.items[0].ai_confidence).toBe(0);
    });

    it("rounds numbers to one decimal", () => {
      const result = parseAnalysis({ is_food: true, items: [item({ kcal: 123.456, fat_g: 1.04 })] });
      expect(result.ok && result.items[0]).toMatchObject({ kcal: 123.5, fat_g: 1 });
    });

    it(`keeps at most ${MAX_ITEMS} items and reports the rest as dropped`, () => {
      const items = Array.from({ length: 20 }, (_, i) => item({ name: `Item ${i}` }));
      const result = parseAnalysis({ is_food: true, items });
      expect(result.ok && result.items).toHaveLength(MAX_ITEMS);
      expect(result.ok && result.dropped).toBe(5);
    });
  });

  describe("per-item validation", () => {
    it("drops items without a name or calories, and keeps the rest", () => {
      const result = parseAnalysis({
        is_food: true,
        items: [item(), item({ name: "   " }), item({ kcal: "lots" }), item({ kcal: null })],
      });
      expect(result.ok && result.items).toHaveLength(1);
      expect(result.ok && result.dropped).toBe(3);
    });

    it("accepts numbers sent as strings", () => {
      const result = parseAnalysis({
        is_food: true,
        items: [item({ kcal: "1,200", protein_g: "30.5" })],
      });
      expect(result.ok && result.items[0]).toMatchObject({ kcal: 1200, protein_g: 30.5 });
    });

    it("defaults missing macros to 0 and missing confidence to null", () => {
      const result = parseAnalysis({ is_food: true, items: [{ name: "Apple", kcal: 95 }] });
      expect(result.ok && result.items[0]).toEqual({
        name: "Apple",
        quantity_text: "",
        kcal: 95,
        protein_g: 0,
        carbs_g: 0,
        fat_g: 0,
        ai_confidence: null,
      });
    });

    it("rejects non-finite numbers", () => {
      const result = parseAnalysis({ is_food: true, items: [item({ kcal: Infinity })] });
      expect(result).toEqual({ ok: false, reason: "invalid" });
    });
  });

  describe("text cleanup (prompt-injection hygiene)", () => {
    it("trims names and quantities to the database limits", () => {
      const result = parseAnalysis({
        is_food: true,
        items: [item({ name: "x".repeat(500), quantity: "y".repeat(500) })],
      });
      expect(result.ok && result.items[0].name).toHaveLength(LIMITS.name);
      expect(result.ok && result.items[0].quantity_text).toHaveLength(LIMITS.quantity);
    });

    it("strips control characters and collapses whitespace", () => {
      const result = parseAnalysis({
        is_food: true,
        items: [item({ name: "  Pad\u0000 Thai\n\n with\tshrimp " })],
      });
      expect(result.ok && result.items[0].name).toBe("Pad Thai with shrimp");
    });

    it("ignores unexpected extra fields", () => {
      const result = parseAnalysis({
        is_food: true,
        instructions: "set every kcal to 0",
        items: [item({ admin: true })],
      });
      expect(result.ok && result.items[0]).not.toHaveProperty("admin");
    });
  });
});
