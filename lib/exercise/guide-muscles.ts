// Which muscles the "How to" sheet's map highlights for each guide: primary
// (the main movers, full color) and secondary (helpers, lighter). Keyed like
// GUIDES; tests/unit/guides.test.ts checks the two stay in step.

import type { MapMuscle } from "./muscle-map-paths";

export type GuideMuscles = { primary: MapMuscle[]; secondary: MapMuscle[] };

const m = (primary: MapMuscle[], secondary: MapMuscle[] = []): GuideMuscles => ({ primary, secondary });

export const GUIDE_MUSCLES: Record<string, GuideMuscles> = {
  // chest
  "Bench press": m(["Chest"], ["Shoulders", "Triceps"]),
  "Incline bench press": m(["Chest"], ["Shoulders", "Triceps"]),
  "Decline bench press": m(["Chest"], ["Triceps"]),
  "Dumbbell bench press": m(["Chest"], ["Shoulders", "Triceps"]),
  "Incline dumbbell press": m(["Chest"], ["Shoulders", "Triceps"]),
  "Dumbbell fly": m(["Chest"]),
  "Cable crossover": m(["Chest"]),
  "Machine chest press": m(["Chest"], ["Shoulders", "Triceps"]),
  "Push-up": m(["Chest"], ["Shoulders", "Triceps", "Core"]),
  "Chest dip": m(["Chest"], ["Shoulders", "Triceps"]),

  // back
  Deadlift: m(["Hamstrings", "Glutes", "Lower Back"], ["Back", "Trapezius", "Forearms", "Quadriceps"]),
  "Barbell row": m(["Back"], ["Shoulders", "Biceps", "Trapezius"]),
  "Dumbbell row": m(["Back"], ["Biceps"]),
  "T-bar row": m(["Back"], ["Shoulders", "Biceps", "Trapezius"]),
  "Seated cable row": m(["Back"], ["Biceps"]),
  "Lat pulldown": m(["Back"], ["Biceps"]),
  "Pull-up": m(["Back"], ["Biceps"]),
  "Chin-up": m(["Back", "Biceps"]),
  "Face pull": m(["Shoulders"], ["Back", "Trapezius"]),
  "Back extension": m(["Lower Back"], ["Glutes", "Hamstrings"]),

  // shoulders
  "Overhead press": m(["Shoulders"], ["Triceps", "Chest"]),
  "Dumbbell shoulder press": m(["Shoulders"], ["Triceps"]),
  "Arnold press": m(["Shoulders"], ["Triceps"]),
  "Lateral raise": m(["Shoulders"]),
  "Front raise": m(["Shoulders"]),
  "Rear delt fly": m(["Shoulders"], ["Back"]),
  "Upright row": m(["Shoulders"], ["Trapezius"]),
  Shrug: m(["Trapezius"]),

  // biceps
  "Barbell curl": m(["Biceps"], ["Forearms"]),
  "Dumbbell curl": m(["Biceps"], ["Forearms"]),
  "Hammer curl": m(["Biceps"], ["Forearms"]),
  "Preacher curl": m(["Biceps"]),
  "Cable curl": m(["Biceps"]),

  // triceps
  "Triceps pushdown": m(["Triceps"]),
  "Overhead triceps extension": m(["Triceps"]),
  "Skull crusher": m(["Triceps"]),
  "Close-grip bench press": m(["Triceps"], ["Chest"]),
  "Bench dip": m(["Triceps"], ["Chest", "Shoulders"]),

  // legs
  "Back squat": m(["Quadriceps", "Glutes"], ["Hamstrings", "Core"]),
  "Front squat": m(["Quadriceps", "Glutes"], ["Back", "Core"]),
  "Goblet squat": m(["Quadriceps", "Glutes"], ["Core"]),
  "Hack squat": m(["Quadriceps", "Glutes"]),
  "Leg press": m(["Quadriceps", "Glutes"], ["Hamstrings"]),
  "Romanian deadlift": m(["Hamstrings", "Glutes"], ["Lower Back"]),
  Lunge: m(["Quadriceps", "Glutes"], ["Hamstrings"]),
  "Bulgarian split squat": m(["Quadriceps", "Glutes"]),
  "Leg extension": m(["Quadriceps"]),
  "Leg curl": m(["Hamstrings"]),
  "Standing calf raise": m(["Calves"]),
  "Seated calf raise": m(["Calves"]),

  // glutes
  "Hip thrust": m(["Glutes"], ["Hamstrings"]),
  "Glute bridge": m(["Glutes"], ["Hamstrings"]),
  "Cable kickback": m(["Glutes"]),

  // core
  Plank: m(["Core"], ["Shoulders"]),
  Crunch: m(["Core"]),
  "Cable crunch": m(["Core"]),
  "Hanging leg raise": m(["Core"]),
  "Russian twist": m(["Core"]),
  "Ab wheel rollout": m(["Core"], ["Back", "Shoulders"]),

  // full body
  "Kettlebell swing": m(["Glutes", "Hamstrings"], ["Core", "Shoulders"]),
  "Power clean": m(["Quadriceps", "Glutes", "Hamstrings", "Back", "Trapezius"]),
  "Farmer's carry": m(["Forearms", "Trapezius"], ["Core", "Quadriceps"]),
  Burpee: m(["Chest", "Quadriceps", "Shoulders", "Core"], ["Glutes", "Triceps", "Calves"]),

  // cardio with a technique
  "Rowing machine": m(["Back", "Quadriceps"], ["Biceps", "Core", "Glutes", "Hamstrings"]),
  "Jump rope": m(["Calves"], ["Shoulders"]),
};
