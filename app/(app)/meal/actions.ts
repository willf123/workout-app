"use server";

import { updateMealSchema } from "@/lib/meals/schema";
import type { Json } from "@/lib/supabase/database.types";
import { getSession, SESSION_EXPIRED } from "@/lib/supabase/session";

// Edit and delete a saved meal. Both run as the signed-in user, so RLS limits
// them to the user's own meals.

export type MealResult = { ok: true } | { ok: false; message: string };

/** Replaces the meal type and items in one transaction (update_meal). */
export async function updateMeal(mealId: string, input: unknown): Promise<MealResult> {
  const session = await getSession();
  if (!session) return { ok: false, message: SESSION_EXPIRED };
  const parsed = updateMealSchema.safeParse(input);
  if (!parsed.success || typeof mealId !== "string") {
    return { ok: false, message: "Some values weren't valid. Check the items and try again." };
  }

  const { error } = await session.supabase.rpc("update_meal", {
    p_meal_id: mealId,
    p_meal_type: parsed.data.meal_type,
    p_items: parsed.data.items as Json,
  });
  if (error) {
    console.error("[updateMeal] failed", error.message);
    return {
      ok: false,
      message: error.code === "P0002" ? "This meal no longer exists." : "We couldn't save your changes. Try again.",
    };
  }
  return { ok: true };
}

/** Deletes the meal (its items cascade), then its photo. */
export async function deleteMeal(mealId: string): Promise<MealResult> {
  const session = await getSession();
  if (!session) return { ok: false, message: SESSION_EXPIRED };
  const { supabase } = session;

  const { data, error } = await supabase.from("meals").delete().eq("id", mealId).select("photo_path");
  if (error) {
    console.error("[deleteMeal] failed", error.message);
    return { ok: false, message: "We couldn't delete this meal. Try again." };
  }
  const photoPath = data?.[0]?.photo_path;
  if (photoPath) {
    // The meal is already gone, so a failure here only leaves an unreferenced
    // file in the user's private folder. Log it rather than fail the delete.
    const { error: removeError } = await supabase.storage.from("meal-photos").remove([photoPath]);
    if (removeError) console.error("[deleteMeal] couldn't remove photo", photoPath, removeError.message);
  }
  return { ok: true };
}
