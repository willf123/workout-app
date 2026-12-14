"use client";

import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { niceTicks } from "@/lib/trends/aggregate";

// One series of columns, used for daily calories and the weekly training
// charts. Marks follow the dataviz specs: columns at most 24px wide with a 4px
// rounded top, a hairline solid grid, recessive axes, text in text colors.
// Tooltips enhance; every value is also in the table under the chart.

export type Column = { key: string; label: string; value: number | null; detail: string };

type Props = {
  data: Column[];
  /** Short tick text for each column's x position. */
  tick: (key: string) => string;
  /** Which keys get a tick; the rest stay unlabeled so ticks never collide. */
  tickKeys: string[];
  reference?: { value: number; label: string } | null;
};

const AXIS = { fill: "var(--muted-foreground)", fontSize: 11 };

export function ColumnChart({ data, tick, tickKeys, reference }: Props) {
  const ticks = niceTicks(Math.max(0, ...data.map((d) => d.value ?? 0), reference?.value ?? 0));
  // One style per axis: in full below 10,000 (0 / 500 / 1,000), compact once
  // the axis reaches it (0 / 5K / 10K).
  const compact = (ticks.at(-1) ?? 0) >= 10_000;
  const formatValue = (v: number) => (compact && v > 0 ? `${v / 1000}K` : v.toLocaleString("en-US"));
  return (
    <div className="flex flex-col gap-1.5">
      <div className="h-48 w-full" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 16, right: 18, bottom: 0, left: 0 }} barCategoryGap="20%">
            <CartesianGrid vertical={false} stroke="var(--border)" strokeWidth={1} />
            <XAxis
              dataKey="key"
              ticks={tickKeys}
              tickFormatter={tick}
              tick={AXIS}
              tickLine={false}
              axisLine={{ stroke: "var(--border)" }}
              interval={0}
            />
            <YAxis
              width={44}
              tick={AXIS}
              tickLine={false}
              axisLine={false}
              tickFormatter={formatValue}
              ticks={ticks}
              domain={[0, ticks.at(-1) ?? 1]}
              interval={0}
            />
            <Tooltip
              cursor={{ fill: "var(--muted)", opacity: 0.6 }}
              content={({ active, payload }) => {
                const row = active ? (payload?.[0]?.payload as Column | undefined) : undefined;
                if (!row) return null;
                return (
                  <div className="rounded-md border bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-sm">
                    <p className="font-semibold tabular-nums">{row.detail}</p>
                    <p className="text-muted-foreground">{row.label}</p>
                  </div>
                );
              }}
            />
            {reference && (
              <ReferenceLine y={reference.value} stroke="var(--foreground)" strokeOpacity={0.55} strokeWidth={1.5} />
            )}
            <Bar dataKey="value" fill="var(--series)" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      {/* The reference line's key sits under the plot, where no column can cover it. */}
      {reference && (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className="h-0.5 w-4 rounded-full bg-foreground/55" aria-hidden />
          <span className="tabular-nums">{reference.label}</span>
        </p>
      )}
    </div>
  );
}

/** The same numbers as a table, for screen readers and anyone who prefers it. */
export function ChartTable({ caption, head, rows }: { caption: string; head: [string, string]; rows: Column[] }) {
  return (
    <details className="text-xs">
      <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Show as a table</summary>
      <table className="mt-2 w-full tabular-nums">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="text-left text-muted-foreground">
            <th scope="col" className="py-1 font-medium">
              {head[0]}
            </th>
            <th scope="col" className="py-1 text-right font-medium">
              {head[1]}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-t">
              <th scope="row" className="py-1 text-left font-normal">
                {r.label}
              </th>
              <td className="py-1 text-right">{r.detail}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
