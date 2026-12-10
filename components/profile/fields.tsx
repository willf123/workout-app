"use client";

// Form pieces shared by onboarding and settings. Values are strings in the
// user's display units; lib/profile/schema.ts parses them into metric.

import { useId } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { TARGET_KEYS, type HeightValue, type TargetKey, type TargetStrings } from "@/lib/profile/form";
import type { Units } from "@/lib/units";

export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="text-sm text-destructive">
      {message}
    </p>
  );
}

type Option<T extends string> = { value: T; label: string; hint?: string };

/** A radio group drawn as tappable cards. */
export function ChoiceList<T extends string>({
  legend,
  name,
  options,
  value,
  onChange,
  srOnlyLegend = false,
}: {
  legend: string;
  name: string;
  options: Option<T>[];
  value: T | null;
  onChange: (value: T) => void;
  srOnlyLegend?: boolean;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className={cn("mb-2 text-sm font-medium", srOnlyLegend && "sr-only")}>{legend}</legend>
      {options.map((o) => (
        <label
          key={o.value}
          className={cn(
            "flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
            value === o.value ? "border-foreground bg-muted" : "hover:bg-muted/50",
          )}
        >
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={value === o.value}
            onChange={() => onChange(o.value)}
            className="size-4 accent-foreground"
          />
          <span className="flex flex-col">
            <span className="text-sm font-medium">{o.label}</span>
            {o.hint && <span className="text-xs text-muted-foreground">{o.hint}</span>}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

export function UnitsSwitch({ value, onChange }: { value: Units; onChange: (units: Units) => void }) {
  return (
    <ChoiceList
      legend="Units"
      name="units"
      value={value}
      onChange={onChange}
      options={[
        { value: "metric", label: "Metric", hint: "kg, cm, km" },
        { value: "imperial", label: "Imperial", hint: "lb, ft and in, mi" },
      ]}
    />
  );
}

export function HeightField({
  units,
  value,
  onChange,
  error,
}: {
  units: Units;
  value: HeightValue;
  onChange: (value: HeightValue) => void;
  error?: string;
}) {
  const id = useId();
  const errorId = `${id}-error`;
  const invalid = error ? { "aria-invalid": true, "aria-describedby": errorId } : {};
  return (
    <div className="flex flex-col gap-2">
      {units === "metric" ? (
        <>
          <Label htmlFor={`${id}-cm`}>Height (cm)</Label>
          <Input
            id={`${id}-cm`}
            inputMode="decimal"
            autoComplete="off"
            value={value.cm}
            onChange={(e) => onChange({ ...value, cm: e.target.value })}
            {...invalid}
          />
        </>
      ) : (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">Height</legend>
          <div className="flex gap-2">
            <div className="flex flex-1 items-center gap-2">
              <Input
                id={`${id}-ft`}
                aria-label="Feet"
                inputMode="numeric"
                autoComplete="off"
                value={value.ft}
                onChange={(e) => onChange({ ...value, ft: e.target.value })}
                {...invalid}
              />
              <span className="text-sm text-muted-foreground" aria-hidden>
                ft
              </span>
            </div>
            <div className="flex flex-1 items-center gap-2">
              <Input
                aria-label="Inches"
                inputMode="numeric"
                autoComplete="off"
                value={value.inches}
                onChange={(e) => onChange({ ...value, inches: e.target.value })}
                {...invalid}
              />
              <span className="text-sm text-muted-foreground" aria-hidden>
                in
              </span>
            </div>
          </div>
        </fieldset>
      )}
      <FieldError id={errorId} message={error} />
    </div>
  );
}

export function NumberField({
  label,
  value,
  onChange,
  error,
  hint,
  inputMode = "decimal",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
  inputMode?: "decimal" | "numeric";
}) {
  const id = useId();
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        inputMode={inputMode}
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
      />
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}

const TARGET_LABELS: Record<TargetKey, string> = {
  kcal: "Calories (kcal)",
  protein_g: "Protein (g)",
  carbs_g: "Carbs (g)",
  fat_g: "Fat (g)",
};

export function TargetsEditor({
  value,
  onChange,
  errors,
}: {
  value: TargetStrings;
  onChange: (value: TargetStrings) => void;
  errors: Partial<Record<TargetKey, string>>;
}) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {TARGET_KEYS.map((key) => (
        <NumberField
          key={key}
          label={TARGET_LABELS[key]}
          inputMode="numeric"
          value={value[key]}
          error={errors[key]}
          onChange={(v) => onChange({ ...value, [key]: v })}
        />
      ))}
    </div>
  );
}
