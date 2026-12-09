"use client";

import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { isIsoDate } from "@/lib/meals/dates";

// Back arrow on /log. When logging to a past day (?date=), it returns to that
// day's diary; the diary page itself rejects dates outside its range.
export function BackToDiary() {
  const date = useSearchParams().get("date");
  return <BackLink href={date && isIsoDate(date) ? `/diary/${date}` : "/diary"} />;
}

export function BackLink({ href }: { href: string }) {
  return (
    <Button asChild variant="ghost" size="icon-sm" className="-ml-2">
      <Link href={href} aria-label="Back to diary">
        <ChevronLeft />
      </Link>
    </Button>
  );
}
