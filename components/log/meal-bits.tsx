"use client";

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { MEAL_LABELS, MEAL_TYPES, type MealType } from "@/lib/meals/time";
import { cn } from "@/lib/utils";

// Small pieces shared by the log flow and the meal edit view.

export function MealTypePicker({
  value,
  onChange,
  disabled,
  id = "meal-type",
}: {
  value: MealType;
  onChange: (value: MealType) => void;
  disabled?: boolean;
  id?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span id={`${id}-label`} className="text-xs font-medium text-muted-foreground">
        Meal
      </span>
      <ToggleGroup
        type="single"
        variant="outline"
        value={value}
        onValueChange={(next) => next && onChange(next as MealType)}
        disabled={disabled}
        aria-labelledby={`${id}-label`}
        className="w-full"
        spacing={0}
      >
        {MEAL_TYPES.map((type) => (
          <ToggleGroupItem
            key={type}
            value={type}
            // Single-select items are radios (data-state), not aria-pressed buttons.
            className="flex-1 data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
          >
            {MEAL_LABELS[type]}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}

export function MealPhoto({ url, dimmed, alt = "Your meal" }: { url: string; dimmed?: boolean; alt?: string }) {
  return (
    // A blob: URL or a short-lived signed URL, neither of which next/image can cache.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt={alt}
      className={cn("max-h-64 w-full rounded-lg object-cover transition-opacity", dimmed && "opacity-60")}
    />
  );
}
