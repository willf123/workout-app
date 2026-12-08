"use client";

import { CircleAlert, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  LOW_CONFIDENCE,
  MAX_ITEMS,
  draftTotals,
  type DraftErrors,
  type DraftItem,
  type NumberField,
} from "@/lib/meals/draft";
import { cn } from "@/lib/utils";

// Editable list of food items, shared by the AI review card and the manual
// form. Every value stays a string until checkDrafts() runs on save.

type Props = {
  items: DraftItem[];
  errors: Record<string, DraftErrors>;
  onChange: (items: DraftItem[]) => void;
  onAdd: () => void;
  disabled?: boolean;
};

// Short visible labels so the four fields fit one row on a phone.
const NUMBER_FIELDS: { field: NumberField; label: string; spoken: string }[] = [
  { field: "kcal", label: "kcal", spoken: "Calories" },
  { field: "protein_g", label: "Protein g", spoken: "Protein in grams" },
  { field: "carbs_g", label: "Carbs g", spoken: "Carbs in grams" },
  { field: "fat_g", label: "Fat g", spoken: "Fat in grams" },
];

export function ItemEditor({ items, errors, onChange, onAdd, disabled }: Props) {
  const update = (key: string, patch: Partial<DraftItem>) =>
    onChange(items.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  const remove = (key: string) => onChange(items.filter((item) => item.key !== key));

  const totals = draftTotals(items);

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-3">
        {items.map((item, index) => {
          const e = errors[item.key] ?? {};
          const id = (field: string) => `${item.key}-${field}`;
          const lowConfidence = item.ai_confidence !== null && item.ai_confidence < LOW_CONFIDENCE;
          return (
            <li key={item.key} className="rounded-lg border bg-background p-3">
              <div className="flex items-start gap-2">
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <Label htmlFor={id("name")} className="sr-only">
                    Item {index + 1} name
                  </Label>
                  <Input
                    id={id("name")}
                    value={item.name}
                    placeholder="Food, e.g. Grilled chicken"
                    maxLength={200}
                    autoComplete="off"
                    disabled={disabled}
                    aria-invalid={!!e.name}
                    aria-describedby={e.name ? id("name-error") : undefined}
                    onChange={(ev) => update(item.key, { name: ev.target.value })}
                    className="font-medium"
                  />
                  {e.name && <FieldError id={id("name-error")}>{e.name}</FieldError>}
                  <Label htmlFor={id("qty")} className="sr-only">
                    Item {index + 1} portion
                  </Label>
                  <Input
                    id={id("qty")}
                    value={item.quantity_text}
                    placeholder="Portion, e.g. 1 cup or 150 g"
                    maxLength={100}
                    autoComplete="off"
                    disabled={disabled}
                    onChange={(ev) => update(item.key, { quantity_text: ev.target.value })}
                    className="h-7 text-xs"
                  />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={disabled}
                  onClick={() => remove(item.key)}
                  aria-label={`Remove ${item.name || `item ${index + 1}`}`}
                >
                  <Trash2 />
                </Button>
              </div>

              {lowConfidence && (
                <Badge variant="outline" className="mt-2 text-amber-700 dark:text-amber-400">
                  <CircleAlert data-icon="inline-start" />
                  Unsure: check this one
                </Badge>
              )}

              <div className="mt-2 grid grid-cols-4 gap-2">
                {NUMBER_FIELDS.map(({ field, label, spoken }) => (
                  <div key={field} className="flex min-w-0 flex-col gap-1">
                    <Label htmlFor={id(field)} className="text-[11px] font-normal text-muted-foreground">
                      <span aria-hidden>{label}</span>
                      <span className="sr-only">{spoken}</span>
                    </Label>
                    <Input
                      id={id(field)}
                      value={item[field]}
                      inputMode="decimal"
                      autoComplete="off"
                      placeholder="0"
                      disabled={disabled}
                      aria-invalid={!!e[field]}
                      aria-describedby={e[field] ? id(`${field}-error`) : undefined}
                      onChange={(ev) => update(item.key, { [field]: ev.target.value })}
                      className={cn("tabular-nums", field === "kcal" && "font-medium")}
                    />
                  </div>
                ))}
              </div>
              {NUMBER_FIELDS.map(({ field }) =>
                e[field] ? (
                  <FieldError key={field} id={id(`${field}-error`)} className="mt-1">
                    {e[field]}
                  </FieldError>
                ) : null,
              )}
            </li>
          );
        })}
      </ul>

      <Button
        type="button"
        variant="outline"
        onClick={onAdd}
        disabled={disabled || items.length >= MAX_ITEMS}
        className="self-start"
      >
        <Plus data-icon="inline-start" />
        Add item
      </Button>

      <div
        className="flex items-baseline justify-between rounded-lg bg-muted px-3 py-2 tabular-nums"
        aria-live="polite"
      >
        <span className="text-sm font-medium">
          Total <span className="text-lg font-semibold">{totals.kcal}</span> kcal
        </span>
        <span className="text-xs text-muted-foreground">
          P {totals.protein_g} g · C {totals.carbs_g} g · F {totals.fat_g} g
        </span>
      </div>
    </div>
  );
}

function FieldError({ id, className, children }: { id: string; className?: string; children: React.ReactNode }) {
  return (
    <p id={id} className={cn("text-xs text-destructive", className)}>
      {children}
    </p>
  );
}
