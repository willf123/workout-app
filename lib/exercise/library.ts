// The exercise list as the app sees it (built-ins plus the user's own), and
// the pure search / grouping / validation the Workout screens share.

import { z } from "zod";
import { MUSCLE_GROUPS, MUSCLE_LABELS, type ExerciseKind, type MuscleGroup } from "./catalog";
import type { SpeedMet } from "./met";

export type Exercise = {
  id: string;
  name: string;
  kind: ExerciseKind;
  muscleGroup: MuscleGroup | null;
  met: number | null;
  metBySpeed: SpeedMet[] | null;
  custom: boolean;
};

export type ExerciseRow = {
  id: string;
  user_id: string | null;
  name: string;
  kind: string;
  muscle_group: string | null;
  met: number | null;
  met_by_speed: unknown;
};

const isMuscle = (v: string | null): v is MuscleGroup => v != null && (MUSCLE_GROUPS as readonly string[]).includes(v);

function speedTable(raw: unknown): SpeedMet[] | null {
  if (!Array.isArray(raw)) return null;
  const rows = raw.filter(
    (r): r is SpeedMet =>
      r != null && typeof r === "object" && typeof r.speed_kmh === "number" && typeof r.met === "number",
  );
  return rows.length ? rows : null;
}

/** A database row -> Exercise. Unknown kinds or groups are tolerated, not trusted. */
export function toExercise(row: ExerciseRow): Exercise {
  const kind: ExerciseKind = row.kind === "cardio" ? "cardio" : "strength";
  return {
    id: row.id,
    name: row.name,
    kind,
    muscleGroup: kind === "strength" && isMuscle(row.muscle_group) ? row.muscle_group : null,
    met: row.met == null ? null : Number(row.met),
    metBySpeed: kind === "cardio" ? speedTable(row.met_by_speed) : null,
    custom: row.user_id != null,
  };
}

export type ExerciseFilter = "all" | "mine" | "cardio" | MuscleGroup;

export const FILTERS: { value: ExerciseFilter; label: string }[] = [
  { value: "all", label: "All" },
  ...MUSCLE_GROUPS.map((m) => ({ value: m as ExerciseFilter, label: MUSCLE_LABELS[m] })),
  { value: "cardio", label: "Cardio" },
  { value: "mine", label: "Mine" },
];

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

export const groupLabel = (e: Pick<Exercise, "kind" | "muscleGroup">) =>
  e.kind === "cardio" ? "Cardio" : e.muscleGroup ? MUSCLE_LABELS[e.muscleGroup] : "Other";

/**
 * Every word of the query must start a word of the name or group, ignoring
 * case and punctuation: "pushup" finds "Push-up", "run" finds "Running" but
 * not "Crunch", and "dumb row" needs both words.
 */
export function matches(e: Exercise, query: string): boolean {
  const words = query.split(/\s+/).map(squash).filter(Boolean);
  if (words.length === 0) return true;
  const hay = `${e.name} ${groupLabel(e)}`.split(/\s+/).map(squash).filter(Boolean);
  return words.every((w) => hay.some((h) => h.startsWith(w)));
}

function inFilter(e: Exercise, filter: ExerciseFilter): boolean {
  if (filter === "all") return true;
  if (filter === "mine") return e.custom;
  if (filter === "cardio") return e.kind === "cardio";
  return e.kind === "strength" && e.muscleGroup === filter;
}

const GROUP_ORDER = [...MUSCLE_GROUPS.map((m) => MUSCLE_LABELS[m]), "Other", "Cardio"];

/** Filtered, searched and grouped in the catalog's order, names A–Z within a group. */
export function groupExercises(
  list: readonly Exercise[],
  query: string,
  filter: ExerciseFilter,
): { label: string; items: Exercise[] }[] {
  const groups = new Map<string, Exercise[]>();
  for (const e of list) {
    if (!inFilter(e, filter) || !matches(e, query)) continue;
    const label = groupLabel(e);
    const items = groups.get(label);
    if (items) items.push(e);
    else groups.set(label, [e]);
  }
  return GROUP_ORDER.filter((label) => groups.has(label)).map((label) => ({
    label,
    items: groups.get(label)!.sort((a, b) => a.name.localeCompare(b.name)),
  }));
}

export const CUSTOM_NAME_MAX = 60;

export const customExerciseSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("strength"),
    name: z.string().trim().min(1).max(CUSTOM_NAME_MAX),
    muscleGroup: z.enum(MUSCLE_GROUPS),
  }),
  z.object({
    kind: z.literal("cardio"),
    name: z.string().trim().min(1).max(CUSTOM_NAME_MAX),
    met: z.number().min(1).max(30),
  }),
]);
export type CustomExerciseInput = z.infer<typeof customExerciseSchema>;

/** True when the name is taken by a built-in or one of the user's own (case-insensitive). */
export function nameTaken(list: readonly Pick<Exercise, "name">[], name: string): boolean {
  const n = name.trim().toLowerCase();
  return list.some((e) => e.name.toLowerCase() === n);
}
