"use server";

import { sniffImageType, type ImageType } from "@/lib/ai/input";
import { awardXp } from "@/lib/gamification/server";
import { PHOTO_MAX_SAVE_BYTES } from "@/lib/image/fit";
import { saveMealSchema } from "@/lib/meals/schema";
import { isDiaryDate } from "@/lib/meals/dates";
import {
  favoriteNameSchema,
  MAX_FAVORITES,
  readSnapshot,
  toSnapshot,
} from "@/lib/meals/favorites";
import { isMealType } from "@/lib/meals/time";
import type { Json } from "@/lib/supabase/database.types";
import { getSession, SESSION_EXPIRED, userToday } from "@/lib/supabase/session";

// Saves a reviewed meal (or a logged favorite): photo -> meals row -> meal_items rows.
// Runs as the signed-in user, so RLS and the storage policies apply; the
// user id comes from the session, never from the client. If a later step
// fails, earlier ones are undone so no half-saved meal or orphan photo is
// left behind.

export type SaveMealResult =
  | { ok: true; mealId: string; localDate: string }
  | { ok: false; message: string };

const EXTENSIONS: Record<ImageType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const INVALID = "Some values weren't valid. Check the items and try again.";
const FAILED = "We couldn't save this meal. Try again.";

export async function saveMeal(form: FormData): Promise<SaveMealResult> {
  const session = await getSession();
  if (!session) return { ok: false, message: SESSION_EXPIRED };
  const { supabase, userId } = session;

  const raw = form.get("meal");
  if (typeof raw !== "string" || raw.length > 64_000) return { ok: false, message: INVALID };
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { ok: false, message: INVALID };
  }
  const parsed = saveMealSchema.safeParse(json);
  if (!parsed.success) return { ok: false, message: INVALID };
  const meal = parsed.data;

  // Optional photo: the one that was analyzed, or kept for a meal typed by
  // hand after the analysis failed.
  const photo = form.get("photo");
  let photoPath: string | null = null;
  if (photo !== null) {
    if (!(photo instanceof File) || (meal.source !== "photo" && meal.source !== "manual")) {
      return { ok: false, message: INVALID };
    }
    if (photo.size === 0 || photo.size > PHOTO_MAX_SAVE_BYTES) {
      return { ok: false, message: "That photo is too large to save. Try again without it." };
    }
    const bytes = new Uint8Array(await photo.arrayBuffer());
    const type = sniffImageType(bytes);
    if (!type) return { ok: false, message: "That photo isn't a JPEG, PNG or WebP image." };

    photoPath = `${userId}/${crypto.randomUUID()}.${EXTENSIONS[type]}`;
    const { error } = await supabase.storage
      .from("meal-photos")
      .upload(photoPath, bytes, { contentType: type, upsert: false });
    if (error) {
      console.error("[saveMeal] photo upload failed", error.message);
      return { ok: false, message: "We couldn't upload the photo. Try again." };
    }
  }

  const removePhoto = async () => {
    if (!photoPath) return;
    const { error } = await supabase.storage.from("meal-photos").remove([photoPath]);
    if (error) console.error("[saveMeal] couldn't remove orphan photo", photoPath, error.message);
  };

  // The diary groups by the user's local date, so use their timezone.
  const { today } = await userToday({ supabase, userId });
  const localDate = meal.local_date ?? today;
  if (!isDiaryDate(localDate, today)) {
    await removePhoto();
    return { ok: false, message: "You can only log to today or a past day." };
  }

  const { data: row, error: mealError } = await supabase
    .from("meals")
    .insert({
      local_date: localDate,
      meal_type: meal.meal_type,
      source: meal.source,
      photo_path: photoPath,
      ai_raw: meal.source === "manual" ? null : ((meal.ai_raw ?? null) as Json),
    })
    .select("id")
    .single();
  if (mealError || !row) {
    console.error("[saveMeal] meal insert failed", mealError?.message);
    await removePhoto();
    return { ok: false, message: FAILED };
  }

  const { error: itemsError } = await supabase
    .from("meal_items")
    .insert(meal.items.map((item) => ({ ...item, meal_id: row.id })));
  if (itemsError) {
    console.error("[saveMeal] items insert failed", itemsError.message);
    // meal_items cascade with the meal, so this undoes any partial insert.
    await supabase.from("meals").delete().eq("id", row.id);
    await removePhoto();
    return { ok: false, message: FAILED };
  }

  await awardXp(session, { kind: "meal" });
  return { ok: true, mealId: row.id, localDate };
}

// ---------------------------------------------------------------- favorites
// A favorite is a snapshot of a saved meal's items. Logging one copies the
// snapshot into a new meal in a single transaction (log_favorite), with no AI
// call. All three actions run as the user, so RLS scopes them to their rows.

export type FavoriteResult = { ok: true } | { ok: false; message: string };

/** Logs a favorite as a new meal today, or on a past diary day. */
export async function logFavorite(input: {
  favoriteId: string;
  mealType: string;
  localDate?: string;
}): Promise<SaveMealResult> {
  const session = await getSession();
  if (!session) return { ok: false, message: SESSION_EXPIRED };
  if (typeof input.favoriteId !== "string" || !isMealType(input.mealType)) {
    return { ok: false, message: INVALID };
  }
  const { today } = await userToday(session);
  const localDate = input.localDate ?? today;
  if (!isDiaryDate(localDate, today)) {
    return { ok: false, message: "You can only log to today or a past day." };
  }

  const { data: mealId, error } = await session.supabase.rpc("log_favorite", {
    p_favorite_id: input.favoriteId,
    p_meal_type: input.mealType,
    p_local_date: localDate,
  });
  if (error || !mealId) {
    console.error("[logFavorite] failed", error?.message);
    return {
      ok: false,
      message: error?.code === "P0002" ? "That favorite no longer exists." : "We couldn't log that favorite. Try again.",
    };
  }
  await awardXp(session, { kind: "meal" });
  return { ok: true, mealId, localDate };
}

/** Saves a meal's current items (as stored) as a favorite. */
export async function saveFavorite(input: { mealId: string; name: string }): Promise<FavoriteResult> {
  const session = await getSession();
  if (!session) return { ok: false, message: SESSION_EXPIRED };
  const name = favoriteNameSchema.safeParse(input.name);
  if (!name.success || typeof input.mealId !== "string") {
    return { ok: false, message: "Give the favorite a name (up to 100 characters)." };
  }
  const { supabase } = session;

  const { count } = await supabase.from("favorites").select("id", { count: "exact", head: true });
  if ((count ?? 0) >= MAX_FAVORITES) {
    return { ok: false, message: `You can keep up to ${MAX_FAVORITES} favorites. Delete one to add another.` };
  }

  const { data: items, error: readError } = await supabase
    .from("meal_items")
    .select("name, quantity_text, kcal, protein_g, carbs_g, fat_g")
    .eq("meal_id", input.mealId)
    .order("created_at");
  const snapshot = items ? readSnapshot(toSnapshot(items)) : null;
  if (readError || !snapshot) {
    return { ok: false, message: "We couldn't find that meal." };
  }

  const { error } = await supabase.from("favorites").insert({ name: name.data, items: snapshot });
  if (error) {
    console.error("[saveFavorite] insert failed", error.message);
    return { ok: false, message: "We couldn't save the favorite. Try again." };
  }
  return { ok: true };
}

export async function deleteFavorite(favoriteId: string): Promise<FavoriteResult> {
  const session = await getSession();
  if (!session) return { ok: false, message: SESSION_EXPIRED };
  const { error } = await session.supabase.from("favorites").delete().eq("id", favoriteId);
  if (error) {
    console.error("[deleteFavorite] failed", error.message);
    return { ok: false, message: "We couldn't delete that favorite. Try again." };
  }
  return { ok: true };
}
