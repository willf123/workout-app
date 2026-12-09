import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { MealEditor } from "@/components/meal/meal-editor";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { dayLabel, diaryHref } from "@/lib/meals/dates";
import { defaultFavoriteName } from "@/lib/meals/favorites";
import { MEAL_LABELS, type MealType } from "@/lib/meals/time";
import { getSession, userToday } from "@/lib/supabase/session";

export const metadata: Metadata = { title: "Edit meal" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function MealPage({ params }: PageProps<"/meal/[id]">) {
  return (
    <Suspense fallback={<MealSkeleton />}>
      <MealLoader id={params.then((p) => p.id)} />
    </Suspense>
  );
}

async function MealLoader({ id: idParam }: { id: Promise<string> }) {
  await connection();
  const session = await getSession();
  if (!session) {
    return <Missing text="Sign in to see your meals." href="/" cta="Back to home" />;
  }
  const id = await idParam;
  if (!UUID.test(id)) return <Missing text="We couldn't find that meal." href="/diary" cta="Back to diary" />;

  const [{ today }, { data: meal, error }] = await Promise.all([
    userToday(session),
    // RLS returns nothing for another user's meal, same as a missing one.
    session.supabase
      .from("meals")
      .select(
        "id, local_date, meal_type, photo_path, meal_items(name, quantity_text, kcal, protein_g, carbs_g, fat_g, ai_confidence, created_at)",
      )
      .eq("id", id)
      .maybeSingle(),
  ]);
  if (error) console.error("[meal] couldn't load", error.message);
  if (!meal) return <Missing text="We couldn't find that meal. It may have been deleted." href="/diary" cta="Back to diary" />;

  let photoUrl: string | null = null;
  if (meal.photo_path) {
    const { data } = await session.supabase.storage.from("meal-photos").createSignedUrl(meal.photo_path, 60 * 60);
    photoUrl = data?.signedUrl ?? null;
  }

  const items = [...meal.meal_items]
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((item) => ({
      name: item.name,
      quantity_text: item.quantity_text ?? "",
      kcal: item.kcal,
      protein_g: item.protein_g,
      carbs_g: item.carbs_g,
      fat_g: item.fat_g,
      ai_confidence: item.ai_confidence,
    }));
  const mealType = meal.meal_type as MealType;
  const backHref = diaryHref(meal.local_date, today);

  return (
    <>
      <header className="flex items-center gap-1">
        <Button asChild variant="ghost" size="icon-sm" className="-ml-2">
          <Link href={backHref} aria-label="Back to diary">
            <ChevronLeft />
          </Link>
        </Button>
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Edit {MEAL_LABELS[mealType].toLowerCase()}</h1>
          <p className="text-xs text-muted-foreground">{dayLabel(meal.local_date, today)}</p>
        </div>
      </header>
      <MealEditor
        mealId={meal.id}
        mealType={mealType}
        photoUrl={photoUrl}
        items={items}
        backHref={backHref}
        favoriteName={defaultFavoriteName(items)}
      />
    </>
  );
}

function Missing({ text, href, cta }: { text: string; href: string; cta: string }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-lg border p-4">
      <p className="text-sm">{text}</p>
      <Button asChild variant="outline">
        <Link href={href}>{cta}</Link>
      </Button>
    </div>
  );
}

function MealSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-hidden>
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-64" />
    </div>
  );
}
