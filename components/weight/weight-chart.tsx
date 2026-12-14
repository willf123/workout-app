"use client";

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

// Weight over time. A line on a time axis, so gaps between weigh-ins keep
// their true width; the y-axis frames the data rather than starting at zero
// (weight moves by a few percent). Marks follow the dataviz specs: a 2px
// line, 8px dots with a 2px surface ring, a hairline grid. The latest value
// is the "Current" tile above the chart rather than an end label, which
// collided with the line; every value is also in the table view.

export type WeightPoint = { t: number; value: number; label: string; detail: string };

type Props = {
  points: WeightPoint[];
  domain: [number, number];
  xTicks: number[];
  xTick: (t: number) => string;
  yTicks: number[];
};

const AXIS = { fill: "var(--muted-foreground)", fontSize: 11 };

export function WeightChart({ points, domain, xTicks, xTick, yTicks }: Props) {
  return (
    <div className="h-52 w-full" aria-hidden>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 20, right: 18, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" strokeWidth={1} />
          <XAxis
            dataKey="t"
            type="number"
            scale="time"
            domain={domain}
            ticks={xTicks}
            tickFormatter={xTick}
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
            ticks={yTicks}
            domain={[yTicks[0] ?? "auto", yTicks.at(-1) ?? "auto"]}
            interval={0}
            tickFormatter={(v: number) => v.toLocaleString("en-US")}
          />
          <Tooltip
            cursor={{ stroke: "var(--muted-foreground)", strokeWidth: 1 }}
            content={({ active, payload }) => {
              const p = active ? (payload?.[0]?.payload as WeightPoint | undefined) : undefined;
              if (!p) return null;
              return (
                <div className="rounded-md border bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-sm">
                  <p className="font-semibold tabular-nums">{p.detail}</p>
                  <p className="text-muted-foreground">{p.label}</p>
                </div>
              );
            }}
          />
          <Line
            dataKey="value"
            type="linear"
            stroke="var(--series)"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            dot={{ r: 4, fill: "var(--series)", stroke: "var(--card)", strokeWidth: 2 }}
            activeDot={{ r: 6, fill: "var(--series)", stroke: "var(--card)", strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
