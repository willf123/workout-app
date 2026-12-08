import { describe, expect, it } from "vitest";
import { analyzeModels, DEFAULT_FALLBACK_MODEL, DEFAULT_MODEL } from "@/lib/ai/models";

describe("analyzeModels", () => {
  it("defaults to flash-lite with 3.6 Flash as the fallback", () => {
    expect(analyzeModels({})).toEqual([DEFAULT_MODEL, DEFAULT_FALLBACK_MODEL]);
    expect(DEFAULT_MODEL).toBe("gemini-3.5-flash-lite");
  });

  it("uses the env overrides, trimmed", () => {
    expect(analyzeModels({ GEMINI_MODEL: " a ", GEMINI_FALLBACK_MODEL: " b " })).toEqual(["a", "b"]);
  });

  it("treats blank values as unset", () => {
    expect(analyzeModels({ GEMINI_MODEL: " ", GEMINI_FALLBACK_MODEL: "" })).toEqual([
      DEFAULT_MODEL,
      DEFAULT_FALLBACK_MODEL,
    ]);
  });

  it('turns the fallback off with "none"', () => {
    expect(analyzeModels({ GEMINI_FALLBACK_MODEL: "none" })).toEqual([DEFAULT_MODEL]);
  });

  it("doesn't try the same model twice", () => {
    expect(analyzeModels({ GEMINI_MODEL: DEFAULT_FALLBACK_MODEL })).toEqual([DEFAULT_FALLBACK_MODEL]);
  });
});
