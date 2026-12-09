import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, anonymous, deleteGuest, newGuest, type Guest } from "./helpers";

// update_meal and log_favorite run as the caller (security invoker), so RLS
// must keep each guest to their own meals and favorites.
let a: Guest;
let b: Guest;
const day = new Date().toISOString().slice(0, 10);
const banana = { name: "Banana", quantity_text: "1 medium", kcal: 105, protein_g: 1.3, carbs_g: 27, fat_g: 0.4 };

async function mealWithItem(guest: Guest) {
  const { data: meal, error } = await guest.client
    .from("meals")
    .insert({ local_date: day, meal_type: "snack", source: "manual" })
    .select("id")
    .single();
  if (error || !meal) throw error;
  await guest.client.from("meal_items").insert({ ...banana, meal_id: meal.id });
  return meal.id as string;
}

beforeAll(async () => {
  a = await newGuest();
  b = await newGuest();
});

afterAll(async () => {
  await deleteGuest(a);
  await deleteGuest(b);
});

describe("update_meal", () => {
  it("replaces the owner's items and meal type in one call", async () => {
    const id = await mealWithItem(a);
    const { error } = await a.client.rpc("update_meal", {
      p_meal_id: id,
      p_meal_type: "breakfast",
      p_items: [
        { ...banana, ai_confidence: null },
        { name: "Coffee", quantity_text: "", kcal: 5, protein_g: 0, carbs_g: 0, fat_g: 0, ai_confidence: 0.9 },
      ],
    });
    expect(error).toBeNull();

    const { data } = await admin.from("meals").select("meal_type, meal_items(name)").eq("id", id).single();
    expect(data?.meal_type).toBe("breakfast");
    expect(data?.meal_items.map((i: { name: string }) => i.name).sort()).toEqual(["Banana", "Coffee"]);
  });

  it("can't touch another user's meal", async () => {
    const id = await mealWithItem(a);
    const { error } = await b.client.rpc("update_meal", {
      p_meal_id: id,
      p_meal_type: "dinner",
      p_items: [{ ...banana, name: "Hacked" }],
    });
    expect(error?.code).toBe("P0002");

    const { data } = await admin.from("meals").select("meal_type, meal_items(name)").eq("id", id).single();
    expect(data?.meal_type).toBe("snack");
    expect(data?.meal_items).toEqual([{ name: "Banana" }]);
  });

  it("leaves the meal unchanged when an item is invalid", async () => {
    const id = await mealWithItem(a);
    const { error } = await a.client.rpc("update_meal", {
      p_meal_id: id,
      p_meal_type: "lunch",
      p_items: [{ ...banana, kcal: 99_999 }],
    });
    expect(error).not.toBeNull();

    const { data } = await admin.from("meals").select("meal_type, meal_items(kcal)").eq("id", id).single();
    expect(data?.meal_type).toBe("snack");
    expect(data?.meal_items).toEqual([{ kcal: 105 }]);
  });

  it("isn't callable without a session", async () => {
    const { error } = await anonymous.rpc("update_meal", { p_meal_id: crypto.randomUUID(), p_meal_type: "lunch", p_items: [] });
    expect(error).not.toBeNull();
  });
});

describe("log_favorite", () => {
  let favoriteId: string;

  beforeAll(async () => {
    const { data, error } = await a.client
      .from("favorites")
      .insert({ name: "Banana snack", items: [banana] })
      .select("id")
      .single();
    if (error || !data) throw error;
    favoriteId = data.id;
  });

  it("copies the snapshot into a new meal and counts the use", async () => {
    const { data: mealId, error } = await a.client.rpc("log_favorite", {
      p_favorite_id: favoriteId,
      p_meal_type: "snack",
      p_local_date: day,
    });
    expect(error).toBeNull();

    const { data: meal } = await admin
      .from("meals")
      .select("user_id, source, local_date, meal_items(name, kcal)")
      .eq("id", mealId)
      .single();
    expect(meal).toMatchObject({ user_id: a.userId, source: "favorite", local_date: day });
    expect(meal?.meal_items).toEqual([{ name: "Banana", kcal: 105 }]);

    const { data: fav } = await admin.from("favorites").select("use_count").eq("id", favoriteId).single();
    expect(fav?.use_count).toBe(1);
  });

  it("can't log another user's favorite", async () => {
    const { error } = await b.client.rpc("log_favorite", {
      p_favorite_id: favoriteId,
      p_meal_type: "snack",
      p_local_date: day,
    });
    expect(error?.code).toBe("P0002");

    const { count } = await admin.from("meals").select("id", { count: "exact", head: true }).eq("user_id", b.userId);
    expect(count).toBe(0);
  });
});
