import { z } from "zod";
import { MAX_ITEMS } from "@/lib/ai/parse";
import { savedItemSchema } from "./schema";

// Favorites keep a snapshot of a meal's items (favorites.items, jsonb), so
// re-logging one needs no AI call. Pure, so it's unit-tested.

/** Most favorites one user can keep. */
export const MAX_FAVORITES = 50;
/** Matches the favorites.name CHECK constraint. */
export const FAVORITE_NAME_MAX = 100;

/** One stored item: a saved meal item without the AI confidence. */
export const favoriteItemSchema = savedItemSchema.omit({ ai_confidence: true });
export const favoriteItemsSchema = z.array(favoriteItemSchema).min(1).max(MAX_ITEMS);
export type FavoriteItem = z.output<typeof favoriteItemSchema>;

export const favoriteNameSchema = z.string().trim().min(1).max(FAVORITE_NAME_MAX);

type ItemLike = { name: string; quantity_text: string | null; kcal: number; protein_g: number; carbs_g: number; fat_g: number };

/** The snapshot to store, from a meal's items as read from the database. */
export function toSnapshot(items: readonly ItemLike[]): FavoriteItem[] {
  return items.map((item) => ({
    name: item.name,
    quantity_text: item.quantity_text ?? "",
    kcal: Number(item.kcal),
    protein_g: Number(item.protein_g),
    carbs_g: Number(item.carbs_g),
    fat_g: Number(item.fat_g),
  }));
}

/**
 * A default name from the item names: "Oatmeal, banana & coffee", or
 * "Oatmeal, banana + 2 more" for longer meals. Always fits the name limit.
 */
export function defaultFavoriteName(items: readonly { name: string }[]): string {
  const names = items.map((item) => item.name.trim()).filter(Boolean);
  if (names.length === 0) return "My meal";
  let name: string;
  if (names.length === 1) name = names[0];
  else if (names.length <= 3) name = `${names.slice(0, -1).join(", ")} & ${names[names.length - 1]}`;
  else name = `${names.slice(0, 2).join(", ")} + ${names.length - 2} more`;
  return name.length <= FAVORITE_NAME_MAX ? name : `${name.slice(0, FAVORITE_NAME_MAX - 1).trimEnd()}…`;
}

/** Reads a stored snapshot; null if it's malformed (it's jsonb, so check it). */
export function readSnapshot(value: unknown): FavoriteItem[] | null {
  const parsed = favoriteItemsSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
