"use client";

import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { formatMass } from "@/lib/exercise/format";
import { liftFromKg } from "@/lib/exercise/units";
import { kcalStats, macroSplit, targetSplit } from "@/lib/trends/aggregate";
import type { TrendsData } from "@/lib/trends/server";
import { ChartTable, ColumnChart, type Column } from "./column-chart";
import { MacroSplitBar } from "./macro-split";

// The Trends tab: calories and macros over 7 or 30 days, then the last
// 8 weeks of training. The range filter sits above the charts it controls.

const RANGES = [7, 30] as const;
type Range = (typeof RANGES)[number];

// Dates are calendar days, so format them in UTC with a fixed locale: the
// server render and the browser then agree.
const fmt = (opts: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat("en-US", { ...opts, timeZone: "UTC" });
  return (iso: string) => f.format(new Date(`${iso}T00:00:00Z`));
};
const weekday = fmt({ weekday: "short" });
const monthDay = fmt({ month: "short", day: "numeric" });
const fullDate = fmt({ weekday: "short", month: "short", day: "numeric" });
const n = (v: number) => Math.round(v).toLocaleString("en-US");

/** Every `step`th key counted back from the last, so today always has a tick. */
function everyNth(keys: string[], step: number): string[] {
  return keys.filter((_, i) => (keys.length - 1 - i) % step === 0);
}

export function TrendsView({ data }: { data: TrendsData }) {
  const [range, setRange] = useState<Range>(7);
  const days = data.days.slice(-range);
  const stats = kcalStats(days);
  const split = macroSplit(days);
  const target = targetSplit(data.macroTargets);

  const kcalColumns: Column[] = days.map((d) => ({
    key: d.date,
    label: d.date === data.today ? `Today, ${monthDay(d.date)}` : fullDate(d.date),
    value: d.kcal,
    detail: d.kcal === null ? "Nothing logged" : `${n(d.kcal)} kcal`,
  }));

  const unit = data.units === "imperial" ? "lb" : "kg";
  const weekLabel = (w: string) => `Week of ${monthDay(w)}`;
  const tonnageColumns: Column[] = data.weeks.map((w) => ({
    key: w.week,
    label: weekLabel(w.week),
    value: Math.round(liftFromKg(w.tonnageKg, data.units)),
    detail: formatMass(w.tonnageKg, data.units),
  }));
  const cardioColumns: Column[] = data.weeks.map((w) => ({
    key: w.week,
    label: weekLabel(w.week),
    value: w.cardioMin,
    detail: `${n(w.cardioMin)} min`,
  }));
  const weekTicks = everyNth(data.weeks.map((w) => w.week), 2);
  const anyTraining = data.weeks.some((w) => w.tonnageKg > 0 || w.cardioMin > 0);

  return (
    <div className="flex flex-col gap-4">
      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        value={String(range)}
        onValueChange={(v) => v && setRange(Number(v) as Range)}
        aria-label="Time range for calories and macros"
        spacing={0}
      >
        {RANGES.map((r) => (
          <ToggleGroupItem
            key={r}
            value={String(r)}
            className="px-3 data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
          >
            {r} days
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      <Card>
        <CardHeader>
          <CardTitle>Calories each day</CardTitle>
          <CardDescription>
            Food logged over the last {range} days
            {data.kcalTarget !== null && ", against your daily target"}.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <dl className="grid grid-cols-3 gap-2">
            <Stat label="Average" value={stats.average === null ? "–" : n(stats.average)} unit={stats.average === null ? "" : "kcal"} />
            <Stat label="Days logged" value={`${stats.loggedDays}`} unit={`of ${stats.days}`} />
            <Stat label="Target" value={data.kcalTarget === null ? "–" : n(data.kcalTarget)} unit={data.kcalTarget === null ? "" : "kcal"} />
          </dl>
          {stats.loggedDays === 0 ? (
            <Empty>No food logged in the last {range} days.</Empty>
          ) : (
            <figure className="flex flex-col gap-2">
              <figcaption className="sr-only">
                Calories each day for the last {range} days. Average {stats.average} kcal over {stats.loggedDays} logged
                days.
              </figcaption>
              <ColumnChart
                data={kcalColumns}
                tick={range === 7 ? weekday : monthDay}
                tickKeys={range === 7 ? days.map((d) => d.date) : everyNth(days.map((d) => d.date), 7)}
               
                reference={data.kcalTarget === null ? null : { value: data.kcalTarget, label: `Daily target, ${n(data.kcalTarget)} kcal` }}
              />
              <ChartTable caption={`Calories, last ${range} days`} head={["Day", "Calories"]} rows={kcalColumns} />
            </figure>
          )}
          <p className="text-xs text-muted-foreground">
            The target line is your base target; days with exercise had a higher one.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Macro split</CardTitle>
          <CardDescription>Share of calories from each macro, averaged over the days you logged.</CardDescription>
        </CardHeader>
        <CardContent>
          {split ? <MacroSplitBar split={split} target={target} /> : <Empty>No food logged in the last {range} days.</Empty>}
        </CardContent>
      </Card>

      <h2 className="mt-2 text-lg font-semibold tracking-tight">Training, last 8 weeks</h2>
      {!anyTraining ? (
        <Empty>No finished workouts in the last 8 weeks.</Empty>
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Weight lifted each week</CardTitle>
              <CardDescription>Reps × weight over completed sets, in {unit}.</CardDescription>
            </CardHeader>
            <CardContent>
              <figure className="flex flex-col gap-2">
                <figcaption className="sr-only">Weekly tonnage for the last 8 weeks.</figcaption>
                <ColumnChart data={tonnageColumns} tick={monthDay} tickKeys={weekTicks} />
                <ChartTable caption="Weight lifted each week" head={["Week", "Lifted"]} rows={tonnageColumns} />
              </figure>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Cardio minutes each week</CardTitle>
              <CardDescription>Runs, walks, rides and other cardio you logged.</CardDescription>
            </CardHeader>
            <CardContent>
              <figure className="flex flex-col gap-2">
                <figcaption className="sr-only">Weekly cardio minutes for the last 8 weeks.</figcaption>
                <ColumnChart data={cardioColumns} tick={monthDay} tickKeys={weekTicks} />
                <ChartTable caption="Cardio minutes each week" head={["Week", "Minutes"]} rows={cardioColumns} />
              </figure>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-lg bg-muted/60 px-3 py-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-lg leading-tight font-semibold">
        {value}
        {unit && <span className="ml-1 text-xs font-normal text-muted-foreground">{unit}</span>}
      </dd>
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">{children}</p>;
}
