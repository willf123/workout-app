"use client";

import { ChartLine, Dumbbell, MessageCircle, NotebookText, Plus, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { activeTab, NAV_TABS, type NavHref } from "@/lib/nav";
import { cn } from "@/lib/utils";

// The bottom navigation. The bar's height is --nav-h in globals.css, which the
// coach's composer and the offline banner sit above.

const ICONS: Record<NavHref, LucideIcon> = {
  "/diary": NotebookText,
  "/log": Plus,
  "/workout": Dumbbell,
  "/coach": MessageCircle,
  "/trends": ChartLine,
};

/** Reads the path, so the layout renders it inside <Suspense> (cacheComponents). */
export function BottomNav() {
  return <NavBar active={activeTab(usePathname())} />;
}

/** The same bar with no tab marked, while the path streams in. */
export function BottomNavFallback() {
  return <NavBar active={null} />;
}

function NavBar({ active }: { active: NavHref | null }) {
  return (
    <nav
      aria-label="Main"
      data-bottom-nav
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
    >
      <ul className="mx-auto grid h-15 max-w-md grid-cols-5">
        {NAV_TABS.map(({ href, label }) => {
          const current = active === href;
          const Icon = ICONS[href];
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "flex h-full flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                  current ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <span
                  className={cn(
                    "flex h-7 w-12 items-center justify-center rounded-full transition-colors",
                    current && "bg-lime-soft",
                  )}
                >
                  <Icon className="size-5" strokeWidth={current ? 2.25 : 1.75} aria-hidden />
                </span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
