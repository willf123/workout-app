"use client";

import { Loader2, Star } from "lucide-react";
import { useState } from "react";
import { saveFavorite } from "@/app/(app)/log/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FAVORITE_NAME_MAX } from "@/lib/meals/favorites";

// "Save as favorite" button that opens a name field. Saves the meal's items
// as they are stored on the server.

export function SaveAsFavorite({
  mealId,
  defaultName,
  onSaved,
}: {
  mealId: string;
  defaultName: string;
  onSaved?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(defaultName);
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);

  if (state === "saved") {
    return (
      <p className="flex items-center gap-1.5 text-sm text-muted-foreground" role="status">
        <Star className="size-4 fill-current text-amber-500" aria-hidden />
        Saved as a favorite
      </p>
    );
  }
  if (!open) {
    return (
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        <Star data-icon="inline-start" />
        Save as favorite
      </Button>
    );
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    setState("saving");
    setError(null);
    const result = await saveFavorite({ mealId, name }).catch(() => ({
      ok: false as const,
      message: "We couldn't reach the server. Try again.",
    }));
    if (result.ok) {
      setState("saved");
      onSaved?.();
    } else {
      setState("idle");
      setError(result.message);
    }
  }

  return (
    <form onSubmit={submit} className="flex w-full flex-col gap-2 text-left">
      <Label htmlFor="favorite-name">Favorite name</Label>
      <div className="flex gap-2">
        <Input
          id="favorite-name"
          value={name}
          maxLength={FAVORITE_NAME_MAX}
          onChange={(ev) => setName(ev.target.value)}
          disabled={state === "saving"}
          autoFocus
        />
        <Button type="submit" disabled={state === "saving" || name.trim() === ""}>
          {state === "saving" && <Loader2 className="animate-spin" data-icon="inline-start" aria-hidden />}
          Save
        </Button>
      </div>
      {error && (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
