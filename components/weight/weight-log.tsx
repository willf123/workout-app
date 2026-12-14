"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";
import { deleteWeight, saveWeight } from "@/app/(app)/weight/actions";
import { ChartTable } from "@/components/trends/column-chart";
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { refreshProgress } from "@/lib/gamification/notify";
import { addDays, DIARY_DAYS_BACK } from "@/lib/meals/dates";
import { weightString } from "@/lib/profile/form";
import { parseWeight } from "@/lib/profile/schema";
import { kgToLb, type Units } from "@/lib/units";
import { inRange, weightStats, weightTicks, type WeightEntry } from "@/lib/weight/log";
import { WeightChart, type WeightPoint } from "./weight-chart";

// The weight log: record a weigh-in (today or a past day), see the trend over
// 30, 90 or 365 days, and fix or delete entries.

const RANGES = [30, 90, 365] as const;
type Range = (typeof RANGES)[number];
const RANGE_LABEL: Record<Range, string> = { 30: "30 days", 90: "90 days", 365: "1 year" };
const DAY_MS = 86_400_000;

// Calendar dates, so format in UTC with a fixed locale (server and browser agree).
const fmt = (opts: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat("en-US", { ...opts, timeZone: "UTC" });
  return (iso: string) => f.format(new Date(`${iso}T00:00:00Z`));
};
const monthDay = fmt({ month: "short", day: "numeric" });
const fullDate = fmt({ weekday: "short", month: "short", day: "numeric", year: "numeric" });
const monthOnly = fmt({ month: "short" });
const toT = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const toIso = (t: number) => new Date(t).toISOString().slice(0, 10);

export function WeightLog({ entries, today, units }: { entries: WeightEntry[]; today: string; units: Units }) {
  const router = useRouter();
  const id = useId();
  const unit = units === "imperial" ? "lb" : "kg";
  const show = (kg: number) => (units === "imperial" ? kgToLb(kg) : Math.round(kg * 10) / 10);
  const label = (kg: number) => `${show(kg).toLocaleString("en-US")} ${unit}`;

  const latest = entries.at(-1) ?? null;
  const [date, setDate] = useState(today);
  const [value, setValue] = useState(latest ? weightString(latest.kg, units) : "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [range, setRange] = useState<Range>(30);

  const existing = entries.find((e) => e.date === date);

  function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = parseWeight(units, value);
    if (parsed.value == null) {
      setError(parsed.error ?? "Enter your weight.");
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await saveWeight({ localDate: date, weightKg: parsed.value });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(result.replaced ? "Weigh-in updated" : "Weigh-in saved");
      refreshProgress();
      router.refresh();
    });
  }

  function remove(entry: WeightEntry) {
    startTransition(async () => {
      const result = await deleteWeight(entry.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Weigh-in deleted");
      router.refresh();
    });
  }

  // The chart and stats for the chosen range.
  const shown = inRange(entries, today, range);
  const stats = weightStats(shown);
  const start = addDays(today, -(range - 1));
  const domain: [number, number] = [toT(start), toT(today)];
  const tickEvery = range === 30 ? 7 : range === 90 ? 30 : 91;
  const xTicks = Array.from({ length: 5 }, (_, i) => toT(today) - i * tickEvery * DAY_MS)
    .filter((t) => t >= domain[0])
    .reverse();
  const points: WeightPoint[] = shown.map((e) => ({
    t: toT(e.date),
    value: show(e.kg),
    label: fullDate(e.date),
    detail: label(e.kg),
  }));
  const change = stats.change === null ? null : units === "imperial" ? kgToLb(stats.change) : Math.round(stats.change * 10) / 10;

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Log a weigh-in</CardTitle>
          <CardDescription>One per day; a second one that day replaces the first.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="flex flex-col gap-3" aria-busy={pending}>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-2">
                <Label htmlFor={`${id}-date`}>Day</Label>
                <Input
                  id={`${id}-date`}
                  type="date"
                  value={date}
                  min={addDays(today, -DIARY_DAYS_BACK)}
                  max={today}
                  onChange={(e) => setDate(e.target.value || today)}
                  required
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor={`${id}-weight`}>Weight ({unit})</Label>
                <Input
                  id={`${id}-weight`}
                  inputMode="decimal"
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={`${id}-hint`}
                  required
                />
              </div>
            </div>
            <p id={`${id}-hint`} role={error ? "alert" : undefined} className={error ? "text-sm text-destructive" : "text-xs text-muted-foreground"}>
              {error ??
                (existing
                  ? `This replaces ${date === today ? "today's" : `${monthDay(date)}'s`} ${label(existing.kg)}.`
                  : date === today
                    ? "Today's first weigh-in earns XP."
                    : "Past weigh-ins are kept but don't earn XP.")}
            </p>
            <Button type="submit" disabled={pending} className="self-start">
              {pending ? "Saving…" : existing ? "Update weigh-in" : "Save weigh-in"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        value={String(range)}
        onValueChange={(v) => v && setRange(Number(v) as Range)}
        aria-label="Time range for the weight chart"
        spacing={0}
      >
        {RANGES.map((r) => (
          <ToggleGroupItem
            key={r}
            value={String(r)}
            className="px-3 data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
          >
            {RANGE_LABEL[r]}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      <Card>
        <CardHeader>
          <CardTitle>Weight over time</CardTitle>
          <CardDescription>Your weigh-ins over the last {RANGE_LABEL[range]}.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <dl className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-0.5 rounded-lg bg-muted/60 px-3 py-2">
              <dt className="text-xs text-muted-foreground">Current</dt>
              <dd className="text-lg leading-tight font-semibold">{latest ? label(latest.kg) : "–"}</dd>
            </div>
            <div className="flex flex-col gap-0.5 rounded-lg bg-muted/60 px-3 py-2">
              <dt className="text-xs text-muted-foreground">
                {stats.since ? `Change since ${monthDay(stats.since)}` : "Change"}
              </dt>
              <dd className="text-lg leading-tight font-semibold tabular-nums">
                {change === null ? "–" : `${change > 0 ? "+" : change < 0 ? "−" : ""}${Math.abs(change).toLocaleString("en-US")} ${unit}`}
              </dd>
            </div>
          </dl>
          {shown.length === 0 ? (
            <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
              No weigh-ins in the last {RANGE_LABEL[range]}.
            </p>
          ) : (
            <figure className="flex flex-col gap-2">
              <figcaption className="sr-only">
                Weight over the last {RANGE_LABEL[range]}: {shown.length} weigh-ins, latest {stats.latest && label(stats.latest.kg)}.
              </figcaption>
              <WeightChart
                points={points}
                domain={domain}
                xTicks={xTicks}
                xTick={(t) => (range === 365 ? monthOnly(toIso(t)) : monthDay(toIso(t)))}
                yTicks={weightTicks(points.map((p) => p.value))}
              />
              <ChartTable
                caption={`Weigh-ins, last ${RANGE_LABEL[range]}`}
                head={["Day", "Weight"]}
                rows={[...points].reverse().map((p) => ({ key: String(p.t), label: p.label, value: p.value, detail: p.detail }))}
              />
            </figure>
          )}
        </CardContent>
      </Card>

      <section aria-labelledby={`${id}-list`} className="flex flex-col gap-2">
        <h2 id={`${id}-list`} className="text-sm font-semibold">
          Weigh-ins
        </h2>
        <ul className="flex flex-col divide-y rounded-lg border">
          {[...entries].reverse().slice(0, 30).map((e) => (
            <li key={e.id} className="flex items-center justify-between gap-2 py-1 pr-1 pl-3 text-sm">
              <button
                type="button"
                className="flex flex-1 items-center justify-between gap-2 py-1.5 text-left"
                onClick={() => {
                  setDate(e.date);
                  setValue(weightString(e.kg, units));
                  setError(null);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                aria-label={`Edit ${fullDate(e.date)}, ${label(e.kg)}`}
              >
                <span>{e.date === today ? "Today" : fullDate(e.date)}</span>
                <span className="font-medium tabular-nums">{label(e.kg)}</span>
              </button>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    disabled={pending || entries.length <= 1}
                    aria-label={`Delete ${fullDate(e.date)}`}
                    title={entries.length <= 1 ? "Keep at least one weigh-in" : "Delete"}
                  >
                    <Trash2 />
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Delete this weigh-in?</AlertDialogTitle>
                    <AlertDialogDescription>
                      {label(e.kg)} on {fullDate(e.date)}. XP you earned for it stays.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction variant="destructive" onClick={() => remove(e)}>
                      Delete
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </li>
          ))}
        </ul>
        {entries.length > 30 && (
          <p className="text-xs text-muted-foreground">Showing the latest 30; the chart and its table have the rest.</p>
        )}
      </section>
    </div>
  );
}
