"use client";

import { Loader2, Plus, Star, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";

// Saved favorites with a one-tap Log button. Logging copies the stored items
// into a new meal on the server, so it needs no AI call.

export type FavoriteSummary = {
  id: string;
  name: string;
  kcal: number;
  /** e.g. "Oatmeal, banana, coffee" */
  items: string;
};

type Props = {
  favorites: FavoriteSummary[];
  onLog: (id: string) => void;
  onDelete?: (id: string) => void;
  /** The favorite being logged or deleted, if any. */
  busyId: string | null;
  disabled?: boolean;
};

export function FavoritesList({ favorites, onLog, onDelete, busyId, disabled }: Props) {
  if (favorites.length === 0) {
    return (
      <div className="flex flex-col items-center gap-1 rounded-lg border border-dashed px-4 py-6 text-center">
        <Star className="size-6 text-muted-foreground" aria-hidden />
        <p className="text-sm font-medium">No favorites yet</p>
        <p className="text-xs text-muted-foreground">
          Save a meal as a favorite from the diary, then log it again here in one tap.
        </p>
      </div>
    );
  }

  return (
    <ul className="flex flex-col gap-2">
      {favorites.map((fav) => {
        const busy = busyId === fav.id;
        return (
          <li key={fav.id} className="flex items-center gap-2 rounded-lg border bg-background p-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{fav.name}</p>
              <p className="truncate text-xs text-muted-foreground">
                <span className="tabular-nums">{fav.kcal} kcal</span> · {fav.items}
              </p>
            </div>
            {onDelete && (
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => onDelete(fav.id)}
                disabled={disabled || busyId !== null}
                aria-label={`Delete favorite ${fav.name}`}
              >
                <Trash2 />
              </Button>
            )}
            <Button
              size="sm"
              onClick={() => onLog(fav.id)}
              disabled={disabled || busyId !== null}
              aria-label={`Log ${fav.name}`}
            >
              {busy ? <Loader2 className="animate-spin" data-icon="inline-start" aria-hidden /> : <Plus data-icon="inline-start" />}
              Log
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
