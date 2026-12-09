"use client";

import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { addDays, DIARY_DAYS_BACK, diaryHref, isDiaryDate } from "@/lib/meals/dates";

// Previous / next day arrows around the day's name. The name doubles as a
// native date picker, which gives phones their own calendar UI.
export function DateNav({ date, today, label }: { date: string; today: string; label: string }) {
  const router = useRouter();
  const prev = addDays(date, -1);
  const next = addDays(date, 1);
  const hasPrev = isDiaryDate(prev, today);
  const hasNext = isDiaryDate(next, today);

  return (
    <nav aria-label="Choose a day" className="flex items-center justify-between gap-2">
      {hasPrev ? (
        <Button asChild variant="ghost" size="icon">
          <Link href={diaryHref(prev, today)} aria-label="Previous day">
            <ChevronLeft />
          </Link>
        </Button>
      ) : (
        <Button variant="ghost" size="icon" disabled aria-label="Previous day">
          <ChevronLeft />
        </Button>
      )}

      <label className="relative flex cursor-pointer items-center gap-2 rounded-md px-3 py-1.5 text-base font-semibold hover:bg-muted focus-within:ring-3 focus-within:ring-ring/50">
        <CalendarDays className="size-4 text-muted-foreground" aria-hidden />
        <span>{label}</span>
        <input
          type="date"
          aria-label="Pick a date"
          value={date}
          min={addDays(today, -DIARY_DAYS_BACK)}
          max={today}
          className="absolute inset-0 cursor-pointer opacity-0"
          // Desktop browsers only open the calendar from its icon; open it on any click.
          onClick={(ev) => ev.currentTarget.showPicker?.()}
          onChange={(ev) => {
            const value = ev.target.value;
            if (isDiaryDate(value, today)) router.push(diaryHref(value, today));
          }}
        />
      </label>

      {hasNext ? (
        <Button asChild variant="ghost" size="icon">
          <Link href={diaryHref(next, today)} aria-label="Next day">
            <ChevronRight />
          </Link>
        </Button>
      ) : (
        <Button variant="ghost" size="icon" disabled aria-label="Next day">
          <ChevronRight />
        </Button>
      )}
    </nav>
  );
}
