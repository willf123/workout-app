import { describe, expect, it } from "vitest";
import { CATALOG } from "@/lib/exercise/catalog";
import { demoSearchUrl, GUIDES, guideFor } from "@/lib/exercise/guides";

describe("exercise guides", () => {
  it("covers every built-in strength exercise", () => {
    const missing = CATALOG.filter((e) => e.kind === "strength" && !GUIDES[e.name]).map((e) => e.name);
    expect(missing).toEqual([]);
  });

  it("has no guide for a name that isn't in the catalog", () => {
    const names = new Set(CATALOG.map((e) => e.name));
    expect(Object.keys(GUIDES).filter((name) => !names.has(name))).toEqual([]);
  });

  it("keeps each guide short: 3–5 cues, 1–2 mistakes, all non-empty sentences", () => {
    for (const [name, g] of Object.entries(GUIDES)) {
      expect(g.cues.length, name).toBeGreaterThanOrEqual(3);
      expect(g.cues.length, name).toBeLessThanOrEqual(5);
      expect(g.mistakes.length, name).toBeGreaterThanOrEqual(1);
      expect(g.mistakes.length, name).toBeLessThanOrEqual(2);
      expect(g.muscles.trim(), name).not.toBe("");
      for (const line of [...g.cues, ...g.mistakes]) expect(line, name).toMatch(/^[A-Z0-9].*\.$/);
    }
  });

  it("gives custom exercises no guide, even with a built-in name", () => {
    expect(guideFor({ name: "Bench press", custom: false })).toBe(GUIDES["Bench press"]);
    expect(guideFor({ name: "Bench press", custom: true })).toBeNull();
    expect(guideFor({ name: "Yoga", custom: false })).toBeNull();
  });

  it("builds an encoded YouTube search", () => {
    expect(demoSearchUrl("Farmer's carry", "strength")).toBe(
      "https://www.youtube.com/results?search_query=how%20to%20do%20Farmer's%20carry%20proper%20form",
    );
    expect(demoSearchUrl("Rowing machine", "cardio")).toContain("Rowing%20machine%20technique%20for%20beginners");
  });
});
