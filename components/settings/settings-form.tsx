"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { refreshProgress } from "@/lib/gamification/notify";
import { applyCalculatedTargets, saveSettings, type SettingsResult } from "@/app/(app)/settings/actions";
import {
  ChoiceList,
  HeightField,
  NumberField,
  TargetsEditor,
  UnitsSwitch,
} from "@/components/profile/fields";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ACTIVITY_LEVELS,
  FORMULAS,
  GOALS,
  type ActivityLevel,
  type DailyTargets,
  type Formula,
  type Goal,
} from "@/lib/nutrition/tdee";
import {
  convertHeight,
  convertWeight,
  heightStrings,
  parseTargets,
  targetStrings,
  weightString,
  type HeightValue,
  type TargetKey,
} from "@/lib/profile/form";
import {
  ACTIVITY_LABELS,
  FORMULA_LABELS,
  GENDER_LABELS,
  GENDERS,
  GOAL_LABELS,
  needsFormulaChoice,
  parseAge,
  parseHeight,
  parseWeight,
  type Gender,
} from "@/lib/profile/schema";
import type { Units } from "@/lib/units";

export type SettingsInitial = {
  units: Units;
  gender: Gender;
  formula: Formula;
  age: number;
  heightCm: number;
  weightKg: number;
  activity: ActivityLevel;
  goal: Goal;
  targets: DailyTargets;
  targetsOverridden: boolean;
  /** The calculated targets, when the saved ones are the user's own and differ. */
  suggested: DailyTargets | null;
};

type Errors = Partial<Record<"age" | "height" | "weight" | "formula", string>>;

export function SettingsForm({ initial }: { initial: SettingsInitial }) {
  // The last saved height and weight, so untouched fields are re-shown from
  // the stored metric value when units change, never from rounded strings.
  const [stored, setStored] = useState({ heightCm: initial.heightCm, weightKg: initial.weightKg });
  const [units, setUnits] = useState<Units>(initial.units);
  const [gender, setGender] = useState<Gender>(initial.gender);
  const [formula, setFormula] = useState<Formula | null>(needsFormulaChoice(initial.gender) ? initial.formula : null);
  const [age, setAge] = useState(String(initial.age));
  const [height, setHeight] = useState<HeightValue>(heightStrings(initial.heightCm, initial.units));
  const [heightTouched, setHeightTouched] = useState(false);
  const [weight, setWeight] = useState(weightString(initial.weightKg, initial.units));
  const [weightTouched, setWeightTouched] = useState(false);
  const [activity, setActivity] = useState<ActivityLevel>(initial.activity);
  const [goal, setGoal] = useState<Goal>(initial.goal);
  const [targets, setTargets] = useState(targetStrings(initial.targets));
  const [targetsTouched, setTargetsTouched] = useState(false);
  const [overridden, setOverridden] = useState(initial.targetsOverridden);
  const [suggested, setSuggested] = useState<DailyTargets | null>(initial.suggested);
  const [errors, setErrors] = useState<Errors>({});
  const [targetErrors, setTargetErrors] = useState<Partial<Record<TargetKey, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function changeUnits(next: Units) {
    setHeight(heightTouched ? convertHeight(height, units, next) : heightStrings(stored.heightCm, next));
    setWeight(weightTouched ? convertWeight(weight, units, next) : weightString(stored.weightKg, next));
    setUnits(next);
  }

  function applyResult(result: SettingsResult, message: string) {
    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    setFormError(null);
    setTargets(targetStrings(result.targets));
    setTargetsTouched(false);
    setOverridden(result.targetsOverridden);
    setSuggested(result.suggested);
    toast.success(message);
  }

  function save() {
    const next: Errors = {};
    const a = parseAge(age);
    if (a.error) next.age = a.error;
    const h = heightTouched ? parseHeight(units, height.cm, height.ft, height.inches) : null;
    if (h?.error) next.height = h.error;
    const w = weightTouched ? parseWeight(units, weight) : null;
    if (w?.error) next.weight = w.error;
    if (needsFormulaChoice(gender) && !formula) next.formula = "Choose which formula to use.";
    const t = targetsTouched ? parseTargets(targets) : null;
    setErrors(next);
    setTargetErrors(t?.errors ?? {});
    if (Object.keys(next).length || t?.errors) {
      setFormError("Fix the fields marked below.");
      return;
    }

    const heightCm = h?.value ?? null;
    const weightKg = w?.value ?? null;
    startTransition(async () => {
      const result = await saveSettings({
        units,
        gender,
        formula: needsFormulaChoice(gender) ? formula : gender === "male" ? "male" : "female",
        age: a.value,
        heightCm,
        weightKg,
        activity,
        goal,
        targets: t?.targets ?? null,
      });
      if (result.ok) {
        setStored((s) => ({ heightCm: heightCm ?? s.heightCm, weightKg: weightKg ?? s.weightKg }));
        setHeightTouched(false);
        setWeightTouched(false);
      }
      applyResult(result, "Settings saved");
      // A new weigh-in earns XP.
      if (result.ok && weightKg != null) refreshProgress();
    });
  }

  function recalculate() {
    startTransition(async () => applyResult(await applyCalculatedTargets(), "Targets recalculated"));
  }

  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <Card>
        <CardHeader>
          <CardTitle>Units</CardTitle>
        </CardHeader>
        <CardContent>
          <UnitsSwitch value={units} onChange={changeUnits} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Body</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <ChoiceList
            legend="Gender (only used for the calorie formula)"
            name="gender"
            value={gender}
            onChange={setGender}
            options={GENDERS.map((g) => ({ value: g, label: GENDER_LABELS[g] }))}
          />
          {needsFormulaChoice(gender) && (
            <div className="flex flex-col gap-2">
              <ChoiceList
                legend="Calorie formula"
                name="formula"
                value={formula}
                onChange={setFormula}
                options={FORMULAS.map((f) => ({ value: f, label: FORMULA_LABELS[f] }))}
              />
              {errors.formula && <p className="text-sm text-destructive">{errors.formula}</p>}
            </div>
          )}
          <NumberField label="Age (years)" inputMode="numeric" value={age} onChange={setAge} error={errors.age} />
          <HeightField
            units={units}
            value={height}
            error={errors.height}
            onChange={(v) => {
              setHeight(v);
              setHeightTouched(true);
            }}
          />
          <NumberField
            label={`Current weight (${units === "metric" ? "kg" : "lb"})`}
            value={weight}
            error={errors.weight}
            hint="A new weight is saved as today's weigh-in."
            onChange={(v) => {
              setWeight(v);
              setWeightTouched(true);
            }}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Activity and goal</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <ChoiceList
            legend="Activity level"
            name="activity"
            value={activity}
            onChange={setActivity}
            options={ACTIVITY_LEVELS.map((a) => ({ value: a, ...ACTIVITY_LABELS[a] }))}
          />
          <ChoiceList
            legend="Goal"
            name="goal"
            value={goal}
            onChange={setGoal}
            options={GOALS.map((g) => ({ value: g, ...GOAL_LABELS[g] }))}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Daily targets</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">
            {overridden
              ? "These are your own targets, so profile changes don't touch them."
              : "Calculated from your profile, and updated when your weight, activity or goal changes. Edit them to set your own."}
          </p>
          {suggested && (
            <div className="flex flex-col items-start gap-2 rounded-lg bg-muted px-3 py-2 text-sm">
              <p>
                Recalculate? Your profile suggests {suggested.kcal} kcal: {suggested.protein_g} g protein,{" "}
                {suggested.carbs_g} g carbs and {suggested.fat_g} g fat.
              </p>
              <Button type="button" size="sm" variant="outline" onClick={recalculate} disabled={pending}>
                Use the calculated targets
              </Button>
            </div>
          )}
          <TargetsEditor
            value={targets}
            errors={targetErrors}
            onChange={(v) => {
              setTargets(v);
              setTargetsTouched(true);
            }}
          />
        </CardContent>
      </Card>

      {formError && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      )}

      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save changes"}
      </Button>
    </form>
  );
}
