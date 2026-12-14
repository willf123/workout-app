import { ChartLine } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Trends" };

// Placeholder for the bottom navigation's Trends tab. The charts (kcal against
// target, macro split, weight, weekly tonnage and cardio minutes) come in
// Phase 9 (Days 16–17).
export default function TrendsPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Trends</h1>
      <div className="flex flex-col items-start gap-3 rounded-lg border p-4">
        <ChartLine className="size-6 text-muted-foreground" aria-hidden />
        <p className="text-sm">
          Charts of your calories, macros, weight and training are on the way. Until then, the diary shows each day
          and the coach can sum up your week.
        </p>
        <div className="flex gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/diary">Open the diary</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/coach">Ask the coach</Link>
          </Button>
        </div>
      </div>
    </>
  );
}
