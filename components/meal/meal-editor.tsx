"use client";

import { Loader2, Trash2, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { deleteMeal, updateMeal, type MealResult } from "@/app/(app)/meal/actions";
import { ItemEditor } from "@/components/log/item-editor";
import { MealPhoto, MealTypePicker } from "@/components/log/meal-bits";
import { SaveAsFavorite } from "@/components/log/save-favorite";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { FoodItem } from "@/lib/ai/parse";
import { blankDraft, checkDrafts, draftFromItem, type DraftErrors, type DraftItem } from "@/lib/meals/draft";
import { MEAL_LABELS, type MealType } from "@/lib/meals/time";

// Edit view for a saved meal: change items or the meal type, delete it, or
// save it as a favorite. Saving replaces all items in one transaction.

type Props = {
  mealId: string;
  mealType: MealType;
  photoUrl: string | null;
  items: FoodItem[];
  /** Where to go after saving or deleting: the meal's diary day. */
  backHref: string;
  favoriteName: string;
};

const NETWORK_ERROR = "We couldn't reach the server. Check your connection and try again.";
const newKey = () => crypto.randomUUID();

export function MealEditor({ mealId, mealType: initialType, photoUrl, items, backHref, favoriteName }: Props) {
  const router = useRouter();
  // Keys for the initial rows must match between the server render and
  // hydration, so they come from the index; rows added later use random keys.
  const [drafts, setDrafts] = useState<DraftItem[]>(() =>
    items.map((item, index) => draftFromItem(item, `saved-${index}`)),
  );
  const [mealType, setMealType] = useState<MealType>(initialType);
  const [errors, setErrors] = useState<Record<string, DraftErrors>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [pending, startTransition] = useTransition();

  function change(next: DraftItem[]) {
    setDrafts(next);
    setDirty(true);
  }

  function save() {
    const check = checkDrafts(drafts);
    if (!check.ok) {
      setErrors(check.errors);
      setFormError(check.message);
      return;
    }
    setErrors({});
    setFormError(null);
    startTransition(async () => {
      const result: MealResult = await updateMeal(mealId, { meal_type: mealType, items: check.items }).catch(
        () => ({ ok: false, message: NETWORK_ERROR }),
      );
      if (!result.ok) {
        setFormError(result.message);
        return;
      }
      toast.success("Changes saved");
      router.push(backHref);
    });
  }

  function remove() {
    startTransition(async () => {
      const result: MealResult = await deleteMeal(mealId).catch(() => ({ ok: false, message: NETWORK_ERROR }));
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success("Meal deleted");
      router.push(backHref);
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardContent className="flex flex-col gap-4">
          {photoUrl && <MealPhoto url={photoUrl} alt="Photo of this meal" />}
          <ItemEditor
            items={drafts}
            errors={errors}
            onChange={change}
            onAdd={() => change([...drafts, blankDraft(newKey())])}
            disabled={pending}
          />
          <MealTypePicker
            value={mealType}
            onChange={(next) => {
              setMealType(next);
              setDirty(true);
            }}
            disabled={pending}
          />
          {formError && (
            <Alert variant="destructive" role="alert">
              <TriangleAlert />
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          )}
          <Button size="lg" onClick={save} disabled={pending || !dirty} className="h-11">
            {pending && <Loader2 className="animate-spin" data-icon="inline-start" aria-hidden />}
            Save changes
          </Button>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-2">
        {dirty ? (
          <p className="text-xs text-muted-foreground">Save your changes to add this meal to favorites.</p>
        ) : (
          <SaveAsFavorite mealId={mealId} defaultName={favoriteName} />
        )}

        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="ghost" size="sm" className="text-destructive" disabled={pending}>
              <Trash2 data-icon="inline-start" />
              Delete meal
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete this {MEAL_LABELS[initialType].toLowerCase()}?</AlertDialogTitle>
              <AlertDialogDescription>
                The meal{photoUrl ? ", its items and its photo" : " and its items"} will be removed from your diary.
                This can&apos;t be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction variant="destructive" onClick={remove}>
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}
