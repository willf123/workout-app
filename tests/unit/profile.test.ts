import { describe, expect, it } from "vitest";
import { redirectFor } from "@/lib/auth/routes";
import {
  ACTIVITY_FACTOR,
  ACTIVITY_LEVELS,
  ageFrom,
  birthYearFor,
  bmr,
  calculateTargets,
  GOALS,
  MIN_KCAL,
  resolveTargets,
  tdee,
  type BodyStats,
} from "@/lib/nutrition/tdee";
import { convertHeight, convertWeight, heightStrings, macroKcal, parseTargets, weightString } from "@/lib/profile/form";
import { formulaFor, parseAge, parseHeight, parseWeight } from "@/lib/profile/schema";
import { cmToFtIn, formatHeight, formatWeight, ftInToCm, kgToLb, kmToMi, lbToKg, miToKm, unitsForLocale } from "@/lib/units";
import { DEMO_AGE, DEMO_PROFILE } from "@/supabase/seed/demo-week";

const base: BodyStats = { formula: "male", weightKg: 80, heightCm: 180, age: 30, activity: "moderate", goal: "maintain" };

describe("Mifflin-St Jeor", () => {
  it("matches the published formula for each sex, and averages the two", () => {
    // 10*80 + 6.25*180 - 5*30 = 1775
    expect(bmr({ ...base, formula: "male" })).toBe(1780);
    expect(bmr({ ...base, formula: "female" })).toBe(1614);
    expect(bmr({ ...base, formula: "average" })).toBe(1697);
  });

  it("scales by every activity level", () => {
    for (const activity of ACTIVITY_LEVELS) {
      expect(tdee({ ...base, activity })).toBeCloseTo(1780 * ACTIVITY_FACTOR[activity]);
    }
    expect(tdee({ ...base, activity: "sedentary" })).toBeLessThan(tdee({ ...base, activity: "very_active" }));
  });
});

describe("calculateTargets", () => {
  it("adjusts for every goal and rounds kcal to 10", () => {
    const kcal = Object.fromEntries(GOALS.map((goal) => [goal, calculateTargets({ ...base, goal }).kcal]));
    // 1780 * 1.55 = 2759
    expect(kcal).toEqual({ lose: 2260, maintain: 2760, gain: 3060 });
  });

  it("splits macros so they add back up to the calories", () => {
    for (const formula of ["male", "female", "average"] as const) {
      for (const activity of ACTIVITY_LEVELS) {
        for (const goal of GOALS) {
          const t = calculateTargets({ ...base, formula, activity, goal });
          expect(Math.abs(macroKcal(t) - t.kcal)).toBeLessThanOrEqual(10);
          expect(t.fat_g * 9).toBeCloseTo(t.kcal * 0.3, -1);
          expect(t.carbs_g).toBeGreaterThan(0);
        }
      }
    }
  });

  it("sets protein by body weight, higher while losing", () => {
    expect(calculateTargets({ ...base, goal: "maintain" }).protein_g).toBe(128); // 1.6 g/kg
    expect(calculateTargets({ ...base, goal: "lose" }).protein_g).toBe(144); // 1.8 g/kg
  });

  it("caps protein for heavy users on low targets, and never goes below the kcal floor", () => {
    const small = calculateTargets({ formula: "female", weightKg: 45, heightCm: 150, age: 80, activity: "sedentary", goal: "lose" });
    expect(small.kcal).toBe(MIN_KCAL);
    const heavy = calculateTargets({ ...base, weightKg: 200, formula: "female", activity: "sedentary", goal: "lose", age: 90, heightCm: 100 });
    expect(heavy.protein_g * 4).toBeLessThanOrEqual(heavy.kcal * 0.35 + 2);
  });

  it("gives the demo profile the targets it is seeded with", () => {
    expect(DEMO_PROFILE.target_kcal).toBe(1690);
    expect(DEMO_AGE).toBe(32);
    expect(macroKcal({
      kcal: DEMO_PROFILE.target_kcal,
      protein_g: DEMO_PROFILE.target_protein_g,
      carbs_g: DEMO_PROFILE.target_carbs_g,
      fat_g: DEMO_PROFILE.target_fat_g,
    })).toBeCloseTo(1690, -1);
  });
});

describe("resolveTargets (recalculating)", () => {
  const calculated = { kcal: 2000, protein_g: 150, carbs_g: 200, fat_g: 67 };
  const own = { kcal: 1800, protein_g: 160, carbs_g: 150, fat_g: 60 };

  it("follows the calculation when targets aren't overridden", () => {
    expect(resolveTargets({ edited: null, current: { ...calculated, kcal: 2100 }, overridden: false, calculated })).toEqual({
      targets: calculated,
      overridden: false,
      suggested: null,
    });
  });

  it("keeps overridden targets and suggests the calculation instead", () => {
    expect(resolveTargets({ edited: null, current: own, overridden: true, calculated })).toEqual({
      targets: own,
      overridden: true,
      suggested: calculated,
    });
  });

  it("drops the suggestion when overridden targets happen to match", () => {
    expect(resolveTargets({ edited: null, current: calculated, overridden: true, calculated }).suggested).toBeNull();
  });

  it("saves edited targets as overridden, unless they equal the calculation", () => {
    expect(resolveTargets({ edited: own, current: calculated, overridden: false, calculated }).overridden).toBe(true);
    expect(resolveTargets({ edited: { ...calculated }, current: own, overridden: true, calculated })).toEqual({
      targets: calculated,
      overridden: false,
      suggested: null,
    });
  });
});

describe("units", () => {
  it("round-trips 5′11″ and 180.3 cm", () => {
    expect(ftInToCm(5, 11)).toBe(180.3);
    expect(cmToFtIn(180.3)).toEqual({ ft: 5, inches: 11 });
  });

  it("round-trips 180 lb and 81.6 kg", () => {
    expect(lbToKg(180)).toBe(81.6);
    expect(kgToLb(81.6)).toBe(179.9);
    expect(lbToKg(kgToLb(81.6))).toBe(81.6);
  });

  it("never shows 12 inches", () => {
    expect(cmToFtIn(182.6)).toEqual({ ft: 6, inches: 0 }); // 71.9 in
  });

  it("converts distances", () => {
    expect(kmToMi(10)).toBe(6.21);
    expect(miToKm(6.2)).toBe(9.98);
  });

  it("formats for display and picks units from the locale", () => {
    expect(formatHeight(180.3, "imperial")).toBe("5′11″");
    expect(formatHeight(180.3, "metric")).toBe("180 cm");
    expect(formatWeight(81.6, "imperial")).toBe("179.9 lb");
    expect(unitsForLocale("en-US")).toBe("imperial");
    expect(unitsForLocale("en-GB")).toBe("metric");
    expect(unitsForLocale(undefined)).toBe("metric");
  });
});

describe("profile form fields", () => {
  it("parses age, height and weight into metric with friendly errors", () => {
    expect(parseAge("32")).toEqual({ value: 32 });
    expect(parseAge("16").error).toMatch(/adults/);
    expect(parseAge("3.5").error).toBeDefined();
    expect(parseHeight("metric", "168", "", "")).toEqual({ value: 168 });
    expect(parseHeight("imperial", "", "5", "11")).toEqual({ value: 180.3 });
    expect(parseHeight("imperial", "", "5", "")).toEqual({ value: 152.4 });
    expect(parseHeight("imperial", "", "5", "12").error).toBeDefined();
    expect(parseHeight("metric", "40", "", "").error).toBeDefined();
    expect(parseWeight("imperial", "180")).toEqual({ value: 81.65 });
    // Every 0.1 lb entry shows the same again after saving.
    for (const lb of ["99.9", "150.3", "180", "180.1", "245.7", "300.5"]) {
      const { value } = parseWeight("imperial", lb);
      expect(weightString(value!, "imperial")).toBe(String(Number(lb)));
    }
    expect(parseWeight("metric", "68.94")).toEqual({ value: 68.9 });
    expect(parseWeight("metric", "").error).toMatch(/kg/);
    expect(parseWeight("imperial", "20").error).toBeDefined();
  });

  it("converts entered values when the units switch, and clears junk", () => {
    expect(convertHeight({ cm: "180.3", ft: "", inches: "" }, "metric", "imperial")).toEqual({ cm: "", ft: "5", inches: "11" });
    expect(convertHeight({ cm: "", ft: "5", inches: "11" }, "imperial", "metric")).toEqual({ cm: "180.3", ft: "", inches: "" });
    expect(convertHeight({ cm: "abc", ft: "", inches: "" }, "metric", "imperial")).toEqual({ cm: "", ft: "", inches: "" });
    expect(convertWeight("81.6", "metric", "imperial")).toBe("179.9");
    expect(convertWeight("180", "imperial", "metric")).toBe("81.6");
    expect(heightStrings(null, "metric")).toEqual({ cm: "", ft: "", inches: "" });
    expect(weightString(68.3, "imperial")).toBe("150.6");
  });

  it("parses targets and reports each bad field", () => {
    expect(parseTargets({ kcal: "1700", protein_g: "120", carbs_g: "170", fat_g: "57" }).targets).toEqual({
      kcal: 1700,
      protein_g: 120,
      carbs_g: 170,
      fat_g: 57,
    });
    const bad = parseTargets({ kcal: "100", protein_g: "x", carbs_g: "170", fat_g: "57.5" });
    expect(bad.targets).toBeNull();
    expect(Object.keys(bad.errors ?? {})).toEqual(["kcal", "protein_g", "fat_g"]);
  });

  it("picks the formula from gender, or asks for one", () => {
    expect(formulaFor("male", "female")).toBe("male");
    expect(formulaFor("female", null)).toBe("female");
    expect(formulaFor("non_binary", "average")).toBe("average");
    expect(formulaFor("undisclosed", null)).toBeNull();
  });

  it("stores age as a birth year", () => {
    expect(birthYearFor(32, "2026-12-10")).toBe(1994);
    expect(ageFrom(1994, "2026-12-10")).toBe(32);
  });
});

describe("settings route", () => {
  it("needs a finished profile like the other app pages", () => {
    expect(redirectFor("/settings", "", { signedIn: false })).toBe("/login?next=%2Fsettings");
    expect(redirectFor("/settings", "", { signedIn: true, isAnonymous: false, onboarded: false })).toBe("/onboarding");
    expect(redirectFor("/settings", "", { signedIn: true, isAnonymous: true, onboarded: true })).toBeNull();
    expect(redirectFor("/workout", "", { signedIn: false })).toBe("/login?next=%2Fworkout");
  });
});
