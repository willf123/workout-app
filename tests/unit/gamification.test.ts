import { describe, expect, it } from "vitest";
import {
  award,
  currentStreak,
  DAILY_GOAL,
  DAILY_XP_LIMIT,
  EVENT_XP,
  FIRST_CHECKIN_BONUS,
  fromRow,
  initialProgress,
  levelInfo,
  plateCounts,
  progressDiff,
  recentDays,
  STREAK_3_BONUS,
  STREAK_7_BONUS,
  todayCount,
  toRow,
  XP_COOLDOWN_MS,
  type Clock,
  type Progress,
  type XpEvent,
} from "@/lib/gamification/engine";
import { addDays } from "@/lib/meals/dates";

const DAY = "2026-12-11";
/** Noon on `day`, as the user's clock. `seconds` moves the instant on. */
const at = (day = DAY, hour = 12, seconds = 0): Clock => ({
  now: new Date(Date.parse(`${day}T${String(Math.floor(hour)).padStart(2, "0")}:00:00Z`) + seconds * 1000),
  today: day,
  hour,
});
const meal: XpEvent = { kind: "meal" };
const weighIn: XpEvent = { kind: "weigh_in" };
const workout: XpEvent = { kind: "workout" };
const chat = (text = "what should I eat for dinner"): XpEvent => ({ kind: "chat", text });

function run(events: [XpEvent, Clock][], start: Progress = initialProgress) {
  let p = start;
  const gains: number[] = [];
  for (const [e, c] of events) {
    const r = award(p, e, c);
    gains.push(r.gained);
    p = r.next;
  }
  return { p, gains };
}

describe("XP per event", () => {
  it("gives each kind its amount, plus the first-of-day bonus once", () => {
    const { p, gains } = run([
      [meal, at()],
      [weighIn, at()],
      [workout, at()],
      [chat(), at()],
    ]);
    expect(gains).toEqual([EVENT_XP.meal + FIRST_CHECKIN_BONUS, EVENT_XP.weigh_in, EVENT_XP.workout, EVENT_XP.chat]);
    expect(p.xp).toBe(10 + 15 + 5 + 20 + 10);
    expect(p.totalEvents).toBe(4);
  });

  it("applies the word minimum and cooldown to chat only", () => {
    expect(award(initialProgress, chat("hi coach"), at()).reason).toBe("too-short");
    expect(award(initialProgress, chat("hi coach"), at()).gained).toBe(0);

    const first = award(initialProgress, chat(), at()).next;
    const soon = award(first, chat("and for lunch tomorrow"), at(DAY, 12, 5));
    expect(soon).toMatchObject({ gained: 0, reason: "cooldown" });
    const later = award(first, chat("and for lunch tomorrow"), at(DAY, 12, XP_COOLDOWN_MS / 1000));
    expect(later.gained).toBe(EVENT_XP.chat);

    // Logging right after a chat message is never on cooldown, and doesn't start one.
    expect(award(first, meal, at(DAY, 12, 1)).gained).toBe(EVENT_XP.meal);
    expect(award(first, meal, at(DAY, 12, 1)).next.lastChatXpAt).toBe(first.lastChatXpAt);
  });

  it("counts a chat message that earned nothing toward no streak or goal", () => {
    const r = award(initialProgress, chat("ok"), at());
    expect(r.next.streak).toBe(0);
    expect(r.next.today.count).toBe(0);
    expect(r.next.totalEvents).toBe(1);
  });
});

describe("daily XP limits", () => {
  it("stops paying for meals, weigh-ins and workouts past the day's limit", () => {
    const meals = run(Array.from({ length: DAILY_XP_LIMIT.meal! + 2 }, () => [meal, at()] as [XpEvent, Clock]));
    expect(meals.gains.slice(-2)).toEqual([0, 0]);
    expect(meals.p.today.counts.meal).toBe(DAILY_XP_LIMIT.meal);
    expect(meals.p.today.count).toBe(DAILY_XP_LIMIT.meal);
    expect(award(meals.p, meal, at()).reason).toBe("daily-limit");

    // Other kinds still earn, and the limit resets the next day.
    expect(award(meals.p, workout, at()).gained).toBe(EVENT_XP.workout);
    expect(award(meals.p, meal, at(addDays(DAY, 1))).gained).toBe(EVENT_XP.meal + FIRST_CHECKIN_BONUS + 0);

    const weighIns = run([
      [weighIn, at()],
      [weighIn, at()],
    ]);
    expect(weighIns.gains[1]).toBe(0);
    const workouts = run(Array.from({ length: 4 }, () => [workout, at()] as [XpEvent, Clock]));
    expect(workouts.gains[3]).toBe(0);
  });
});

describe("streaks and the daily goal", () => {
  it("builds a streak from any mix of the four events", () => {
    const days = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(DAY, i));
    const kinds: XpEvent[] = [meal, weighIn, workout, chat(), meal, workout, weighIn];
    const { p, gains } = run(days.map((d, i) => [kinds[i], at(d)]));
    expect(p.streak).toBe(7);
    expect(p.bestStreak).toBe(7);
    expect(gains[2]).toBe(EVENT_XP.workout + FIRST_CHECKIN_BONUS + STREAK_3_BONUS);
    expect(gains[6]).toBe(EVENT_XP.weigh_in + FIRST_CHECKIN_BONUS + STREAK_7_BONUS);
    expect(p.activeDays).toEqual(days);
    expect(currentStreak(p, days[6])).toBe(7);
    expect(currentStreak(p, addDays(days[6], 1))).toBe(7);
    expect(currentStreak(p, addDays(days[6], 2))).toBe(0);
  });

  it("restarts the streak after a missed day but keeps the best", () => {
    const { p } = run([
      [meal, at(DAY)],
      [meal, at(addDays(DAY, 1))],
      [meal, at(addDays(DAY, 3))],
    ]);
    expect(p.streak).toBe(1);
    expect(p.bestStreak).toBe(2);
  });

  it("completes the daily goal at the third event of any kind, once", () => {
    const r1 = run([
      [meal, at()],
      [weighIn, at()],
    ]);
    const third = award(r1.p, workout, at());
    expect(third.goalCompleted).toBe(true);
    expect(third.next.goalsHit).toBe(1);
    expect(todayCount(third.next, DAY)).toBe(DAILY_GOAL);
    const fourth = award(third.next, meal, at());
    expect(fourth.goalCompleted).toBe(false);
    expect(fourth.next.goalsHit).toBe(1);
    expect(todayCount(fourth.next, addDays(DAY, 1))).toBe(0);
  });
});

describe("badges and levels", () => {
  it("unlocks the first badge for each kind and the time-of-day badges", () => {
    const { p } = run([
      [meal, at(DAY, 6.5)],
      [weighIn, at()],
      [workout, at(DAY, 23)],
      [chat("can you plan a push pull legs split"), at()],
    ]);
    expect(Object.keys(p.badges).sort()).toEqual(
      ["early-bird", "first-bite", "first-rep", "hello-coach", "night-owl", "on-the-scale", "program-builder", "warm-up"].sort(),
    );
  });

  it("reports level-ups and new badges", () => {
    const start: Progress = { ...initialProgress, xp: 95 };
    const r = award(start, workout, at());
    expect(r.levelUp).toMatchObject({ level: 2, name: "Regular" });
    expect(r.newBadges.map((b) => b.id)).toEqual(["first-rep"]);
    expect(progressDiff(start, r.next)).toEqual({
      gained: r.gained,
      levelUp: r.levelUp,
      newBadges: r.newBadges,
      goalCompleted: false,
    });
  });

  it("levels up on a curve that steepens", () => {
    expect(levelInfo(0)).toMatchObject({ level: 1, into: 0, needed: 100 });
    expect(levelInfo(100)).toMatchObject({ level: 2, into: 0, needed: 150 });
    expect(levelInfo(1999)).toMatchObject({ level: 5, name: "Elite" });
    expect(levelInfo(2000)).toMatchObject({ level: 6, name: "Legend", needed: 1350 });
    expect(levelInfo(3350).name).toBe("Legend II");
    expect(plateCounts(25)).toEqual({ info: levelInfo(25), slots: 8, filled: 2 });
  });
});

describe("the progress row", () => {
  it("round-trips through the database shape and drops unknown badges", () => {
    const { p } = run([
      [meal, at()],
      [chat(), at()],
    ]);
    expect(fromRow(toRow(p))).toEqual(p);
    const row = { ...toRow(p), badges: { ...p.badges, "made-up": 1, "first-bite": "yesterday" } };
    expect(fromRow(row).badges).toEqual({ "hello-coach": p.badges["hello-coach"], "fuel-up": p.badges["fuel-up"] });
  });

  it("lists the last 7 days in the user's calendar", () => {
    const { p } = run([[meal, at(addDays(DAY, -2))]]);
    const days = recentDays(p, DAY);
    expect(days).toHaveLength(7);
    expect(days.at(-1)).toMatchObject({ key: DAY, isToday: true, active: false, label: "F" });
    expect(days.filter((d) => d.active).map((d) => d.key)).toEqual([addDays(DAY, -2)]);
  });
});
