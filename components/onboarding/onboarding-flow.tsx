"use client";

import { ArrowLeft } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { finishOnboarding } from "@/app/onboarding/actions";
import {
  ChoiceList,
  FieldError,
  HeightField,
  NumberField,
  TargetsEditor,
  UnitsSwitch,
} from "@/components/profile/fields";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  ACTIVITY_LEVELS,
  calculateTargets,
  FORMULAS,
  GOAL_KCAL,
  GOALS,
  sameTargets,
  tdee,
  type ActivityLevel,
  type BodyStats,
  type Formula,
  type Goal,
} from "@/lib/nutrition/tdee";
import {
  convertHeight,
  convertWeight,
  macroKcal,
  parseTargets,
  targetStrings,
  type HeightValue,
  type TargetKey,
  type TargetStrings,
} from "@/lib/profile/form";
import {
  ACTIVITY_LABELS,
  FORMULA_LABELS,
  formulaFor,
  GENDER_LABELS,
  GENDERS,
  GOAL_LABELS,
  needsFormulaChoice,
  parseAge,
  parseHeight,
  parseWeight,
  type Gender,
} from "@/lib/profile/schema";
import { formatHeight, type Units } from "@/lib/units";

const STEPS = ["Units", "Gender", "Age", "Height", "Weight", "Activity and goal", "Your targets"] as const;
const REVIEW = STEPS.length - 1;

export function OnboardingFlow({ initialUnits }: { initialUnits: Units }) {
  const [step, setStep] = useState(0);
  const [units, setUnits] = useState<Units>(initialUnits);
  const [gender, setGender] = useState<Gender | null>(null);
  const [chosenFormula, setChosenFormula] = useState<Formula | null>(null);
  const [age, setAge] = useState("");
  const [height, setHeight] = useState<HeightValue>({ cm: "", ft: "", inches: "" });
  const [weight, setWeight] = useState("");
  const [activity, setActivity] = useState<ActivityLevel | null>(null);
  const [goal, setGoal] = useState<Goal | null>(null);
  const [targets, setTargets] = useState<TargetStrings | null>(null);
  const [targetErrors, setTargetErrors] = useState<Partial<Record<TargetKey, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const heading = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  // Move focus to the new step's heading, so screen readers announce it.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    heading.current?.focus();
  }, [step]);

  function changeUnits(next: Units) {
    setHeight((h) => convertHeight(h, units, next));
    setWeight((w) => convertWeight(w, units, next));
    setUnits(next);
  }

  /** Everything the formula needs, once the earlier steps are valid. */
  function stats(): BodyStats | null {
    const formula = gender && formulaFor(gender, chosenFormula);
    const a = parseAge(age).value;
    const h = parseHeight(units, height.cm, height.ft, height.inches).value;
    const w = parseWeight(units, weight).value;
    if (!formula || a == null || h == null || w == null || !activity || !goal) return null;
    return { formula, age: a, heightCm: h, weightKg: w, activity, goal };
  }

  /** The current step's problem, or null when the user can move on. */
  function stepError(): string | null {
    switch (step) {
      case 1:
        if (!gender) return "Choose an option.";
        if (needsFormulaChoice(gender) && !chosenFormula) return "Choose which formula to use.";
        return null;
      case 2:
        return parseAge(age).error ?? null;
      case 3:
        return parseHeight(units, height.cm, height.ft, height.inches).error ?? null;
      case 4:
        return parseWeight(units, weight).error ?? null;
      case 5:
        if (!activity) return "Choose your activity level.";
        if (!goal) return "Choose a goal.";
        return null;
      default:
        return null;
    }
  }

  function next() {
    const problem = stepError();
    setError(problem);
    if (problem) return;
    if (step + 1 === REVIEW) {
      const s = stats();
      // Keep targets the user already edited; otherwise show the fresh calculation.
      const calculated = s && calculateTargets(s);
      if (calculated && (!targets || !edited(targets))) setTargets(targetStrings(calculated));
    }
    setStep(step + 1);
  }

  function back() {
    setError(null);
    setStep(Math.max(0, step - 1));
  }

  function edited(t: TargetStrings): boolean {
    const s = stats();
    const parsed = parseTargets(t);
    return !s || !parsed.targets || !sameTargets(parsed.targets, calculateTargets(s));
  }

  function submit() {
    const s = stats();
    if (!s || !targets || !gender || !activity || !goal) {
      setError("Some answers are missing. Go back and check them.");
      return;
    }
    const parsed = parseTargets(targets);
    if (parsed.errors) {
      setTargetErrors(parsed.errors);
      setError("Fix the targets marked below.");
      return;
    }
    setTargetErrors({});
    setError(null);
    const keepCalculated = sameTargets(parsed.targets, calculateTargets(s));
    startSaving(async () => {
      const result = await finishOnboarding({
        units,
        gender,
        formula: s.formula,
        age: s.age,
        heightCm: s.heightCm,
        weightKg: s.weightKg,
        activity,
        goal,
        targets: keepCalculated ? null : parsed.targets,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
      // On success the action redirects, so only failures come back.
      if (result && !result.ok) setError(result.error);
    });
  }

  const s = step === REVIEW ? stats() : null;
  const calculated = s && calculateTargets(s);
  const parsedTargets = targets && parseTargets(targets).targets;
  const errorId = "onboarding-error";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            Step {step + 1} of {STEPS.length}
          </span>
          <span>{STEPS[step]}</span>
        </div>
        <div
          className="h-1.5 overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-label="Setup progress"
          aria-valuemin={1}
          aria-valuemax={STEPS.length}
          aria-valuenow={step + 1}
        >
          <div className="h-full bg-foreground transition-all" style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} />
        </div>
      </div>

      <form
        className="flex flex-col gap-5"
        noValidate
        // Any edit clears the step's error; Continue checks again.
        onChange={() => {
          if (error && step !== REVIEW) setError(null);
        }}
        onSubmit={(e) => {
          e.preventDefault();
          if (step === REVIEW) submit();
          else next();
        }}
      >
        <h1 ref={heading} tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
          {TITLES[step]}
        </h1>
        <p className="-mt-3 text-sm text-muted-foreground">{INTROS[step]}</p>

        {step === 0 && <UnitsSwitch value={units} onChange={changeUnits} />}

        {step === 1 && (
          <>
            <ChoiceList
              legend="Gender"
              srOnlyLegend
              name="gender"
              value={gender}
              onChange={setGender}
              options={GENDERS.map((g) => ({ value: g, label: GENDER_LABELS[g] }))}
            />
            {gender && needsFormulaChoice(gender) && (
              <ChoiceList
                legend="Which calorie formula should we use?"
                name="formula"
                value={chosenFormula}
                onChange={setChosenFormula}
                options={FORMULAS.map((f) => ({ value: f, label: FORMULA_LABELS[f] }))}
              />
            )}
          </>
        )}

        {step === 2 && (
          <NumberField label="Age (years)" inputMode="numeric" value={age} onChange={setAge} />
        )}

        {step === 3 && <HeightField units={units} value={height} onChange={setHeight} />}

        {step === 4 && (
          <NumberField
            label={`Weight (${units === "metric" ? "kg" : "lb"})`}
            value={weight}
            onChange={setWeight}
            hint="This is your first weigh-in. You can update it any time in Settings."
          />
        )}

        {step === 5 && (
          <>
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
          </>
        )}

        {step === REVIEW && s && calculated && targets && (
          <>
            <div className="rounded-lg bg-muted px-3 py-2 text-sm">
              <p>
                {formatHeight(s.heightCm, units)} · {Number(weight)} {units === "metric" ? "kg" : "lb"} · {s.age} years ·{" "}
                {ACTIVITY_LABELS[s.activity].label.toLowerCase()}
              </p>
              <p className="mt-1 text-muted-foreground">
                Maintenance is about {Math.round(tdee(s) / 10) * 10} kcal a day
                {GOAL_KCAL[s.goal] !== 0 &&
                  (GOAL_KCAL[s.goal] < 0
                    ? `; your goal takes off ${-GOAL_KCAL[s.goal]}`
                    : `; your goal adds ${GOAL_KCAL[s.goal]}`)}
                .
              </p>
            </div>
            <TargetsEditor value={targets} onChange={setTargets} errors={targetErrors} />
            {parsedTargets && Math.abs(macroKcal(parsedTargets) - parsedTargets.kcal) > 50 && (
              <p className="text-xs text-muted-foreground">
                These macros add up to {macroKcal(parsedTargets)} kcal.
              </p>
            )}
            {edited(targets) && (
              <div className="flex flex-col items-start gap-2 text-sm text-muted-foreground">
                <p>Targets you set yourself stay as they are when your weight or goal changes.</p>
                <Button type="button" variant="outline" size="sm" onClick={() => setTargets(targetStrings(calculated))}>
                  Use the calculated targets
                </Button>
              </div>
            )}
          </>
        )}

        {error && (
          step === REVIEW ? (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : (
            <div role="alert">
              <FieldError id={errorId} message={error} />
            </div>
          )
        )}

        <div className="flex gap-2">
          {step > 0 && (
            <Button type="button" variant="outline" onClick={back} disabled={saving}>
              <ArrowLeft data-icon="inline-start" />
              Back
            </Button>
          )}
          <Button type="submit" className="flex-1" disabled={saving}>
            {step === REVIEW ? (saving ? "Saving…" : "Start logging") : "Continue"}
          </Button>
        </div>
      </form>
    </div>
  );
}

const TITLES = [
  "Which units do you use?",
  "What's your gender?",
  "How old are you?",
  "How tall are you?",
  "What do you weigh?",
  "How active are you?",
  "Your daily targets",
];

const INTROS = [
  "You can switch any time in Settings.",
  "Only used to pick the calorie formula (Mifflin-St Jeor).",
  "Age changes how many calories your body burns at rest.",
  "Used with your weight and age to estimate your calorie needs.",
  "Your current weight, as of today.",
  "Your everyday activity sets your maintenance calories; your goal adjusts them.",
  "Calculated from your answers. Change any number if you have your own.",
];
