// Pure gamification engine, ported from fitness-coach (4dcb47d) and extended
// from chat-only to four kinds of event. No React, no storage, no clock: the
// caller passes a Clock in the user's timezone, so the rules are deterministic
// and the server is the only place that runs them.

import { addDays } from "@/lib/meals/dates";

/** XP for each kind of event, before the day and streak bonuses. */
export const EVENT_XP = { meal: 10, weigh_in: 5, workout: 20, chat: 10 } as const;
export const FIRST_CHECKIN_BONUS = 15;
export const STREAK_3_BONUS = 25;
export const STREAK_7_BONUS = 50;
/** Chat only: shorter messages earn nothing. */
export const MIN_WORDS = 3;
/** Chat only: the gap between two chat messages that both earn XP. */
export const XP_COOLDOWN_MS = 20_000;
/**
 * Events of each kind that earn XP per day; more still save but earn nothing,
 * so logging and deleting can't farm XP. Chat is held back by its cooldown and
 * the daily chat cap instead.
 */
export const DAILY_XP_LIMIT: Record<EventKind, number | null> = { meal: 6, weigh_in: 1, workout: 3, chat: null };
/** Events of any kind in one day that complete the daily goal. */
export const DAILY_GOAL = 3;
const ACTIVE_DAYS_KEPT = 60;

export type XpEvent = { kind: "meal" } | { kind: "weigh_in" } | { kind: "workout" } | { kind: "chat"; text: string };
export type EventKind = XpEvent["kind"];

export type BadgeId =
  | "first-rep"
  | "first-bite"
  | "on-the-scale"
  | "hello-coach"
  | "warm-up"
  | "on-a-roll"
  | "week-strong"
  | "fuel-up"
  | "program-builder"
  | "early-bird"
  | "night-owl";

export type Badge = { id: BadgeId; name: string; description: string };

export const BADGES: Badge[] = [
  { id: "first-bite", name: "First Bite", description: "Log your first meal." },
  { id: "on-the-scale", name: "On the Scale", description: "Log your first weigh-in." },
  { id: "first-rep", name: "First Rep", description: "Finish your first workout." },
  { id: "hello-coach", name: "Hello, Coach", description: "Send your first message to the coach." },
  { id: "warm-up", name: "Warm-up", description: `Hit your daily goal of ${DAILY_GOAL} logs.` },
  { id: "on-a-roll", name: "On a Roll", description: "Log something 3 days in a row." },
  { id: "week-strong", name: "Week Strong", description: "Log something 7 days in a row." },
  { id: "fuel-up", name: "Fuel Up", description: "Ask the coach about nutrition." },
  { id: "program-builder", name: "Program Builder", description: "Ask the coach for a training plan or split." },
  { id: "early-bird", name: "Early Bird", description: "Log something before 7 am." },
  { id: "night-owl", name: "Night Owl", description: "Log something after 10 pm." },
];

const FIRST_OF_KIND: Record<EventKind, BadgeId> = {
  meal: "first-bite",
  weigh_in: "on-the-scale",
  workout: "first-rep",
  chat: "hello-coach",
};

const NUTRITION =
  /\b(protein|calorie|calories|macro|macros|diet|meal|meals|nutrition|carb|carbs|fat loss|eat|eating|bulk|cut|supplement|creatine)\b/i;
const PROGRAM = /\b(split|program|programme|routine|plan|ppl|push[\s-]?pull|upper[\s/-]?lower|full[\s-]?body|workout)\b/i;

/** The `progress` row in the engine's shape. Days are YYYY-MM-DD in the user's timezone. */
export type Progress = {
  xp: number;
  totalEvents: number;
  /** When a chat message last earned XP (ms), for the chat cooldown. Stored as `last_xp_at`. */
  lastChatXpAt: number | null;
  streak: number;
  bestStreak: number;
  lastActiveDay: string | null;
  /** Most recent last, capped at 60. */
  activeDays: string[];
  /** Today's XP-earning events, in all and by kind. */
  today: { day: string | null; count: number; counts: Partial<Record<EventKind, number>> };
  goalsHit: number;
  /** Badge id -> unlock time (ms). */
  badges: Partial<Record<BadgeId, number>>;
};

export const initialProgress: Progress = {
  xp: 0,
  totalEvents: 0,
  lastChatXpAt: null,
  streak: 0,
  bestStreak: 0,
  lastActiveDay: null,
  activeDays: [],
  today: { day: null, count: 0, counts: {} },
  goalsHit: 0,
  badges: {},
};

/** "Now" as the user sees it. */
export type Clock = { now: Date; today: string; hour: number };

/* ---------- levels ---------- */

const LEVEL_NAMES = ["Rookie", "Regular", "Committed", "Athlete", "Elite", "Legend"];

/**
 * XP needed to go from `level` to `level + 1`: 100, 150, 300, 550, 900…
 * Steeper than fitness-coach's chat-only curve, because meals, weigh-ins and
 * workouts earn far more per day. Legend (level 6) takes 2,000 XP, about five
 * weeks of everyday logging.
 */
export function xpForLevel(level: number): number {
  return 100 + 50 * (level - 1) ** 2;
}

export function levelName(level: number): string {
  if (level <= LEVEL_NAMES.length) return LEVEL_NAMES[level - 1];
  return `Legend ${toRoman(level - LEVEL_NAMES.length + 1)}`;
}

export type LevelInfo = { level: number; name: string; into: number; needed: number; pct: number };

export function levelInfo(xp: number): LevelInfo {
  let level = 1;
  let remaining = Math.max(0, xp);
  while (remaining >= xpForLevel(level)) {
    remaining -= xpForLevel(level);
    level++;
  }
  const needed = xpForLevel(level);
  return { level, name: levelName(level), into: remaining, needed, pct: remaining / needed };
}

/** Plates for the barbell meter: up to 8 per side, one per 10 XP of the level. */
export function plateCounts(xp: number) {
  const info = levelInfo(xp);
  const slots = Math.min(8, Math.ceil(info.needed / 10));
  return { info, slots, filled: Math.floor(info.pct * slots) };
}

/* ---------- days & streaks ---------- */

/** The streak as it stands today (0 once a day has been missed). */
export function currentStreak(p: Progress, today: string): number {
  if (!p.lastActiveDay) return 0;
  return p.lastActiveDay === today || p.lastActiveDay === addDays(today, -1) ? p.streak : 0;
}

export function checkedInToday(p: Progress, today: string): boolean {
  return p.lastActiveDay === today;
}

/** XP-earning events of one kind so far today. */
export function todayKindCount(p: Progress, kind: EventKind, today: string): number {
  return p.today.day === today ? (p.today.counts[kind] ?? 0) : 0;
}

export function todayCount(p: Progress, today: string): number {
  return p.today.day === today ? p.today.count : 0;
}

/** The last `n` days, oldest first, with whether each was an active day. */
export function recentDays(p: Progress, today: string, n = 7) {
  const active = new Set(p.activeDays);
  return Array.from({ length: n }, (_, i) => {
    const key = addDays(today, i - (n - 1));
    const label = new Date(`${key}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "narrow", timeZone: "UTC" });
    return { key, label, active: active.has(key), isToday: key === today };
  });
}

/* ---------- awarding ---------- */

export type AwardResult = {
  next: Progress;
  gained: number;
  reason: "ok" | "too-short" | "cooldown" | "daily-limit";
  levelUp: LevelInfo | null;
  newBadges: Badge[];
  goalCompleted: boolean;
};

export function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export function award(prev: Progress, event: XpEvent, clock: Clock): AwardResult {
  const { now, today, hour } = clock;
  const next: Progress = {
    ...prev,
    badges: { ...prev.badges },
    today: { ...prev.today, counts: { ...prev.today.counts } },
  };
  next.totalEvents += 1;

  const unlock = (id: BadgeId) => {
    if (!next.badges[id]) next.badges[id] = now.getTime();
  };
  unlock(FIRST_OF_KIND[event.kind]);

  // Chat keeps the coach's rules; logging a meal, a weigh-in or a workout always counts.
  const chat = event.kind === "chat" ? event.text : null;
  const tooShort = chat !== null && wordCount(chat) < MIN_WORDS;
  const onCooldown =
    chat !== null && prev.lastChatXpAt !== null && now.getTime() - prev.lastChatXpAt < XP_COOLDOWN_MS;

  const limit = DAILY_XP_LIMIT[event.kind];
  const overLimit = limit !== null && todayKindCount(prev, event.kind, today) >= limit;

  let gained = 0;
  let goalCompleted = false;

  if (!tooShort && !onCooldown && !overLimit) {
    gained = EVENT_XP[event.kind];

    if (prev.lastActiveDay !== today) {
      gained += FIRST_CHECKIN_BONUS;
      next.streak = prev.lastActiveDay === addDays(today, -1) ? prev.streak + 1 : 1;
      next.bestStreak = Math.max(prev.bestStreak, next.streak);
      next.lastActiveDay = today;
      next.activeDays = [...prev.activeDays.filter((d) => d !== today), today].slice(-ACTIVE_DAYS_KEPT);
      if (next.streak === 3) gained += STREAK_3_BONUS;
      if (next.streak % 7 === 0) gained += STREAK_7_BONUS;
    }

    if (next.today.day !== today) next.today = { day: today, count: 0, counts: {} };
    next.today.count += 1;
    next.today.counts[event.kind] = (next.today.counts[event.kind] ?? 0) + 1;
    if (next.today.count === DAILY_GOAL) {
      goalCompleted = true;
      next.goalsHit += 1;
    }

    next.xp += gained;
    if (chat !== null) next.lastChatXpAt = now.getTime();

    if (next.goalsHit >= 1) unlock("warm-up");
    if (next.streak >= 3) unlock("on-a-roll");
    if (next.streak >= 7) unlock("week-strong");
    if (chat !== null && NUTRITION.test(chat)) unlock("fuel-up");
    if (chat !== null && PROGRAM.test(chat)) unlock("program-builder");
    if (hour >= 4 && hour < 7) unlock("early-bird");
    if (hour >= 22 || hour < 4) unlock("night-owl");
  }

  const before = levelInfo(prev.xp);
  const after = levelInfo(next.xp);
  return {
    next,
    gained,
    reason: tooShort ? "too-short" : onCooldown ? "cooldown" : overLimit ? "daily-limit" : "ok",
    levelUp: after.level > before.level ? after : null,
    newBadges: BADGES.filter((b) => next.badges[b.id] && !prev.badges[b.id]),
    goalCompleted,
  };
}

/** What changed between two snapshots, for the client's toasts. */
export function progressDiff(prev: Progress, next: Progress) {
  const before = levelInfo(prev.xp);
  const after = levelInfo(next.xp);
  return {
    gained: Math.max(0, next.xp - prev.xp),
    levelUp: after.level > before.level ? after : null,
    newBadges: BADGES.filter((b) => next.badges[b.id] && !prev.badges[b.id]),
    goalCompleted: next.goalsHit > prev.goalsHit,
  };
}

/* ---------- the database row ---------- */

export type ProgressRow = {
  xp: number;
  total_events: number;
  last_xp_at: string | null;
  streak: number;
  best_streak: number;
  last_active_day: string | null;
  active_days: string[];
  today_day: string | null;
  today_count: number;
  today_counts: unknown;
  goals_hit: number;
  badges: unknown;
};

const BADGE_IDS = new Set<string>(BADGES.map((b) => b.id));

export function fromRow(row: ProgressRow): Progress {
  const badges: Progress["badges"] = {};
  if (row.badges && typeof row.badges === "object" && !Array.isArray(row.badges)) {
    for (const [id, at] of Object.entries(row.badges as Record<string, unknown>)) {
      if (BADGE_IDS.has(id) && typeof at === "number") badges[id as BadgeId] = at;
    }
  }
  return {
    xp: row.xp,
    totalEvents: row.total_events,
    lastChatXpAt: row.last_xp_at ? Date.parse(row.last_xp_at) : null,
    streak: row.streak,
    bestStreak: row.best_streak,
    lastActiveDay: row.last_active_day,
    activeDays: row.active_days ?? [],
    today: { day: row.today_day, count: row.today_count, counts: readCounts(row.today_counts) },
    goalsHit: row.goals_hit,
    badges,
  };
}

export function toRow(p: Progress): ProgressRow {
  return {
    xp: p.xp,
    total_events: p.totalEvents,
    last_xp_at: p.lastChatXpAt === null ? null : new Date(p.lastChatXpAt).toISOString(),
    streak: p.streak,
    best_streak: p.bestStreak,
    last_active_day: p.lastActiveDay,
    active_days: p.activeDays,
    today_day: p.today.day,
    today_count: p.today.count,
    today_counts: p.today.counts,
    goals_hit: p.goalsHit,
    badges: p.badges,
  };
}

const KINDS = new Set<string>(Object.keys(EVENT_XP));

function readCounts(raw: unknown): Progress["today"]["counts"] {
  const counts: Progress["today"]["counts"] = {};
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    for (const [kind, n] of Object.entries(raw as Record<string, unknown>)) {
      if (KINDS.has(kind) && typeof n === "number" && n >= 0) counts[kind as EventKind] = n;
    }
  }
  return counts;
}

function toRoman(n: number): string {
  const map: [number, string][] = [
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IV"],
    [1, "I"],
  ];
  let out = "";
  for (const [v, s] of map)
    while (n >= v) {
      out += s;
      n -= v;
    }
  return out;
}
