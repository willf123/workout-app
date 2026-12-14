// The bottom navigation's tabs (spec): Diary / Log food / Workout / Coach /
// Trends. Pure, so it's unit-tested. Settings stays in the header.

export type NavTab = { href: string; label: string; also?: readonly string[] };

export const NAV_TABS = [
  { href: "/diary", label: "Diary", also: ["/meal"] },
  { href: "/log", label: "Log food" },
  { href: "/workout", label: "Workout" },
  { href: "/coach", label: "Coach" },
  { href: "/trends", label: "Trends" },
] as const satisfies readonly NavTab[];

export type NavHref = (typeof NAV_TABS)[number]["href"];

const under = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

/** The tab a path belongs to, or null (Settings, for one). */
export function activeTab(path: string): NavHref | null {
  return NAV_TABS.find((t: NavTab) => [t.href, ...(t.also ?? [])].some((p) => under(path, p)))?.href ?? null;
}
