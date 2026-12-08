"use server";

import { sniffImageType, type ImageType } from "@/lib/ai/input";
import { PHOTO_MAX_SAVE_BYTES } from "@/lib/image/fit";
import { saveMealSchema } from "@/lib/meals/schema";
import { FALLBACK_TIMEZONE, localDateIn } from "@/lib/meals/time";
import type { Json } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

// Saves a reviewed meal: photo -> meals row -> meal_items rows.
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
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) {
    return { ok: false, message: "Your session has expired. Reload the page to continue." };
  }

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
  const { data: profile } = await supabase
    .from("profiles")
    .select("timezone")
    .eq("id", userId)
    .maybeSingle();
  const localDate = localDateIn(profile?.timezone ?? FALLBACK_TIMEZONE);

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

  return { ok: true, mealId: row.id, localDate };
}
