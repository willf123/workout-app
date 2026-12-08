import type { FoodItem } from "./parse";

// The /api/analyze contract, shared by the route and the review card.

export type AnalyzeErrorCode =
  | "unauthorized"
  | "invalid_input"
  | "user_cap"
  | "global_cap"
  | "no_food"
  | "timeout"
  | "busy"
  | "ai_error";

export type AnalyzeSuccess = {
  ok: true;
  items: FoodItem[];
  /** Items Gemini returned that failed validation or went over the 15-item limit. */
  dropped: number;
  /** AI logs left today for this user. */
  remaining: number;
  /** Gemini's original JSON, saved with the meal as meals.ai_raw. */
  ai_raw: unknown;
  model: string;
};

export type AnalyzeFailure = {
  ok: false;
  error: {
    code: AnalyzeErrorCode;
    /** Ready to show the user. Every failure also offers the manual form. */
    message: string;
  };
};

export type AnalyzeResponse = AnalyzeSuccess | AnalyzeFailure;
