import { describe, expect, it } from "vitest";
import { CATALOG } from "@/lib/exercise/catalog";
import { GUIDE_MUSCLES } from "@/lib/exercise/guide-muscles";
import { demoSearchUrl, GUIDES, guideFor } from "@/lib/exercise/guides";
import { MAP_MUSCLES, MUSCLE_PATHS } from "@/lib/exercise/muscle-map-paths";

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

  it("gives every guide a muscle map, and the map nothing else", () => {
    expect(Object.keys(GUIDE_MUSCLES).sort()).toEqual(Object.keys(GUIDES).sort());
  });

  it("lists each map muscle once, with at least one main muscle", () => {
    for (const [name, { primary, secondary }] of Object.entries(GUIDE_MUSCLES)) {
      expect(primary.length, name).toBeGreaterThan(0);
      const all = [...primary, ...secondary];
      expect(new Set(all).size, name).toBe(all.length);
    }
  });

  it("has a shape for every muscle the map can highlight", () => {
    const drawn = new Set([...Object.keys(MUSCLE_PATHS.front), ...Object.keys(MUSCLE_PATHS.back)]);
    expect(MAP_MUSCLES.filter((muscle) => !drawn.has(muscle))).toEqual([]);
  });

  it("builds an encoded YouTube search", () => {
    expect(demoSearchUrl("Farmer's carry", "strength")).toBe(
      "https://www.youtube.com/results?search_query=how%20to%20do%20Farmer's%20carry%20proper%20form",
    );
    expect(demoSearchUrl("Rowing machine", "cardio")).toContain("Rowing%20machine%20technique%20for%20beginners");
  });
});
