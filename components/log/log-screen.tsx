"use client";

import {
  Camera,
  CircleCheck,
  ImagePlus,
  Loader2,
  PencilLine,
  RotateCcw,
  Sparkles,
  Star,
  TriangleAlert,
  Type,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { refreshProgress } from "@/lib/gamification/notify";
import {
  deleteFavorite,
  logFavorite,
  saveMeal,
  type SaveMealResult,
} from "@/app/(app)/log/actions";
import { FavoritesList, type FavoriteSummary } from "@/components/log/favorites-list";
import { ItemEditor } from "@/components/log/item-editor";
import { MealPhoto, MealTypePicker } from "@/components/log/meal-bits";
import { MicButton } from "@/components/log/mic-button";
import { SaveAsFavorite } from "@/components/log/save-favorite";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import type { AnalyzeErrorCode, AnalyzeResponse } from "@/lib/ai/api";
import { MAX_TEXT_CHARS } from "@/lib/ai/input";
import { compressPhoto, PhotoReadError } from "@/lib/image/compress";
import {
  blankDraft,
  checkDrafts,
  draftFromItem,
  type DraftErrors,
  type DraftItem,
} from "@/lib/meals/draft";
import { defaultFavoriteName } from "@/lib/meals/favorites";
import { MEAL_LABELS, type MealType } from "@/lib/meals/time";

// The log flow: capture (photo or text) -> analyzing -> review card -> save.
// Any AI failure lands on the manual form with the error shown above it, and
// favorites listed below it, so the user can always finish logging the meal.

type Mode = "photo" | "text" | "favorites";

/** Failures a second try can fix (a busy or stalled model, a dropped connection); not the daily caps. */
const RETRYABLE = new Set<AnalyzeErrorCode>(["timeout", "busy", "ai_error"]);
type AiMode = "photo" | "text" | "voice";
type Stage =
  | { kind: "capture" }
  | { kind: "analyzing"; label: string }
  | { kind: "review"; source: AiMode; aiRaw: unknown; dropped: number; remaining: number }
  /** retry: the request that just failed, when trying it again could help. */
  | { kind: "manual"; error: string | null; retry?: { body: FormData; source: AiMode } }
  | {
      kind: "saved";
      kcal: number;
      mealType: MealType;
      mealId: string;
      localDate: string;
      /** Suggested favorite name; null when the meal came from a favorite. */
      favoriteName: string | null;
    };

type Props = {
  defaultMealType: MealType;
  favorites: FavoriteSummary[];
  /** A past diary day to log to; null for today. */
  logDate: { iso: string; label: string } | null;
};

/** Browser-side limit on waiting for /api/analyze (the server stops Gemini at 15 s). */
const CLIENT_TIMEOUT_MS = 25_000;

const newKey = () => crypto.randomUUID();

export function LogScreen({ defaultMealType, favorites, logDate }: Props) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("photo");
  const [stage, setStage] = useState<Stage>({ kind: "capture" });
  const [text, setText] = useState("");
  /** True once any of the description was dictated, so the meal saves as "voice". */
  const [dictated, setDictated] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const voiceBase = useRef("");
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [drafts, setDrafts] = useState<DraftItem[]>([]);
  const [errors, setErrors] = useState<Record<string, DraftErrors>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [mealType, setMealType] = useState<MealType>(defaultMealType);
  const [saving, startSaving] = useTransition();
  const [busyFavorite, setBusyFavorite] = useState<string | null>(null);
  // Two inputs: "capture" makes phones open the camera straight away; without
  // it, Android 14+ shows the system photo picker, which may hide the camera.
  const cameraInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const pending = useRef<AbortController | null>(null);

  function replacePhoto(next: { blob: Blob; url: string } | null) {
    if (photo) URL.revokeObjectURL(photo.url);
    setPhoto(next);
  }

  function clearForm() {
    setErrors({});
    setFormError(null);
  }

  function openManual(error: string | null) {
    setDrafts((current) => (current.length > 0 ? current : [blankDraft(newKey())]));
    clearForm();
    setStage({ kind: "manual", error });
  }

  function startOver() {
    pending.current?.abort();
    pending.current = null;
    replacePhoto(null);
    setText("");
    setDictated(false);
    setDrafts([]);
    clearForm();
    setMealType(defaultMealType);
    setStage({ kind: "capture" });
  }

  async function analyze(body: FormData, source: AiMode) {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setStage({ kind: "analyzing", label: "Estimating calories…" });
    const timer = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);

    let result: AnalyzeResponse;
    try {
      const res = await fetch("/api/analyze", { method: "POST", body, signal: controller.signal });
      result = (await res.json()) as AnalyzeResponse;
    } catch {
      result = {
        ok: false,
        error: {
          code: "ai_error",
          message: controller.signal.aborted
            ? "The AI took too long. Try again or add it by hand."
            : navigator.onLine
              ? "We couldn't reach the AI. Try again or add it by hand."
              : "You're offline. Add the meal by hand and save it when you're back online.",
        },
      };
    } finally {
      clearTimeout(timer);
    }

    // Cancelled, or replaced by a newer request: drop this answer.
    if (pending.current !== controller) return;
    pending.current = null;

    if (result.ok) {
      setDrafts(result.items.map((item) => draftFromItem(item, newKey())));
      clearForm();
      setStage({
        kind: "review",
        source,
        aiRaw: result.ai_raw,
        dropped: result.dropped,
        remaining: result.remaining,
      });
    } else {
      setDrafts([blankDraft(newKey())]);
      clearForm();
      setStage({
        kind: "manual",
        error: result.error.message,
        retry: RETRYABLE.has(result.error.code) ? { body, source } : undefined,
      });
    }
  }

  async function onPhotoChosen(file: File) {
    setStage({ kind: "analyzing", label: "Preparing photo…" });
    let blob: Blob;
    try {
      blob = await compressPhoto(file);
    } catch (err) {
      replacePhoto(null);
      setDrafts([blankDraft(newKey())]);
      clearForm();
      setStage({
        kind: "manual",
        error: err instanceof PhotoReadError ? err.message : new PhotoReadError().message,
      });
      return;
    }
    replacePhoto({ blob, url: URL.createObjectURL(blob) });
    await analyzePhoto(blob);
  }

  async function analyzePhoto(blob: Blob) {
    const body = new FormData();
    body.set("photo", blob, "meal.jpg");
    await analyze(body, "photo");
  }

  async function analyzeText() {
    const body = new FormData();
    body.set("text", text.trim());
    await analyze(body, dictated ? "voice" : "text");
  }

  function cancelAnalyze() {
    pending.current?.abort();
    pending.current = null;
    setStage({ kind: "capture" });
  }

  function save() {
    const check = checkDrafts(drafts);
    if (!check.ok) {
      setErrors(check.errors);
      setFormError(check.message);
      return;
    }
    clearForm();

    const fromReview = stage.kind === "review";
    const form = new FormData();
    form.set(
      "meal",
      JSON.stringify({
        meal_type: mealType,
        source: fromReview ? stage.source : "manual",
        items: check.items,
        ai_raw: fromReview ? stage.aiRaw : undefined,
        local_date: logDate?.iso,
      }),
    );
    if (photo) form.set("photo", photo.blob, "meal.jpg");
    const kcal = Math.round(check.items.reduce((sum, item) => sum + item.kcal, 0));
    const savedType = mealType;
    const favoriteName = defaultFavoriteName(check.items);

    startSaving(async () => {
      let result: SaveMealResult;
      try {
        result = await saveMeal(form);
      } catch {
        result = { ok: false, message: "We couldn't reach the server. Check your connection and try again." };
      }
      if (!result.ok) {
        setFormError(result.message);
        return;
      }
      toast.success(`Saved to ${MEAL_LABELS[savedType].toLowerCase()}`);
      refreshProgress();
      replacePhoto(null);
      setText("");
      setDictated(false);
      setDrafts([]);
      setStage({
        kind: "saved",
        kcal,
        mealType: savedType,
        mealId: result.mealId,
        localDate: result.localDate,
        favoriteName,
      });
    });
  }

  function logFromFavorite(id: string) {
    const fav = favorites.find((f) => f.id === id);
    if (!fav) return;
    const savedType = mealType;
    setBusyFavorite(id);
    startSaving(async () => {
      let result: SaveMealResult;
      try {
        result = await logFavorite({ favoriteId: id, mealType: savedType, localDate: logDate?.iso });
      } catch {
        result = { ok: false, message: "We couldn't reach the server. Check your connection and try again." };
      }
      setBusyFavorite(null);
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success(`Logged ${fav.name}`);
      refreshProgress();
      pending.current?.abort();
      replacePhoto(null);
      setText("");
      setDictated(false);
      setDrafts([]);
      clearForm();
      setStage({
        kind: "saved",
        kcal: fav.kcal,
        mealType: savedType,
        mealId: result.mealId,
        localDate: result.localDate,
        favoriteName: null,
      });
    });
  }

  function removeFavorite(id: string) {
    setBusyFavorite(id);
    startSaving(async () => {
      const result = await deleteFavorite(id).catch(() => ({ ok: false as const, message: "We couldn't reach the server." }));
      setBusyFavorite(null);
      if (!result.ok) toast.error(result.message);
      else router.refresh();
    });
  }

  // ---------------------------------------------------------------- views

  if (stage.kind === "saved") {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-4 py-6 text-center">
          <CircleCheck className="size-10 text-emerald-600 dark:text-emerald-400" aria-hidden />
          <div>
            <p className="text-lg font-semibold">
              Saved to {MEAL_LABELS[stage.mealType].toLowerCase()}
              {logDate && <span className="font-normal text-muted-foreground"> · {logDate.label}</span>}
            </p>
            <p className="text-sm text-muted-foreground tabular-nums">{stage.kcal} kcal</p>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <Button asChild>
              <Link href={logDate ? `/diary/${stage.localDate}` : "/diary"}>View diary</Link>
            </Button>
            <Button variant="outline" onClick={startOver}>
              Log another meal
            </Button>
          </div>
          {stage.favoriteName !== null && (
            <SaveAsFavorite
              key={stage.mealId}
              mealId={stage.mealId}
              defaultName={stage.favoriteName}
              onSaved={() => router.refresh()}
            />
          )}
        </CardContent>
      </Card>
    );
  }

  if (stage.kind === "analyzing") {
    return (
      <Card aria-busy="true">
        <CardContent className="flex flex-col gap-4">
          {photo && <MealPhoto url={photo.url} dimmed />}
          <p className="flex items-center gap-2 text-sm font-medium" role="status">
            <Loader2 className="size-4 animate-spin" aria-hidden />
            {stage.label}
          </p>
          <div className="flex flex-col gap-2">
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
          </div>
          <Button variant="ghost" onClick={cancelAnalyze} className="self-start">
            Cancel
          </Button>
        </CardContent>
      </Card>
    );
  }

  const editor = (
    <ItemEditor
      items={drafts}
      errors={errors}
      onChange={setDrafts}
      onAdd={() => setDrafts((current) => [...current, blankDraft(newKey())])}
      disabled={saving}
    />
  );

  const saveFooter = (
    <div className="flex flex-col gap-3">
      <MealTypePicker value={mealType} onChange={setMealType} disabled={saving} />
      {formError && (
        <Alert variant="destructive" role="alert">
          <TriangleAlert />
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      )}
      <Button size="lg" onClick={save} disabled={saving} className="h-11">
        {saving && <Loader2 className="animate-spin" data-icon="inline-start" aria-hidden />}
        {saving ? "Saving…" : "Save meal"}
      </Button>
    </div>
  );

  if (stage.kind === "review") {
    return (
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-base">Review your meal</CardTitle>
            <Badge variant="secondary">
              <Sparkles data-icon="inline-start" />
              AI estimate
            </Badge>
          </div>
          <CardDescription>
            Estimates can be off by 20–40%. Check the portions and fix anything that looks wrong.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {photo && <MealPhoto url={photo.url} />}
          {stage.dropped > 0 && (
            <p className="text-xs text-muted-foreground">
              {stage.dropped} more {stage.dropped === 1 ? "item was" : "items were"} left out. Add{" "}
              {stage.dropped === 1 ? "it" : "them"} by hand if needed.
            </p>
          )}
          {editor}
          {saveFooter}
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>
              {stage.remaining} AI {stage.remaining === 1 ? "log" : "logs"} left today
            </span>
            <Button variant="ghost" size="sm" onClick={startOver} disabled={saving}>
              <RotateCcw data-icon="inline-start" />
              Start over
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  // capture and manual share the tabs
  const tab = stage.kind === "manual" ? "manual" : mode;
  // A photo retry needs the photo still attached ("Don't save the photo" drops it).
  const retry =
    stage.kind === "manual" && stage.retry && (stage.retry.source !== "photo" || photo) ? stage.retry : null;

  return (
    <div className="flex flex-col gap-4">
      <Tabs
        value={tab}
        onValueChange={(value) => {
          if (value === "manual") openManual(null);
          else {
            pending.current?.abort();
            setMode(value as Mode);
            clearForm();
            setStage({ kind: "capture" });
          }
        }}
      >
        <TabsList className="w-full">
          <TabsTrigger value="photo">
            <Camera aria-hidden />
            Photo
          </TabsTrigger>
          <TabsTrigger value="text">
            <Type aria-hidden />
            Describe
          </TabsTrigger>
          <TabsTrigger value="manual">
            <PencilLine aria-hidden />
            Manual
          </TabsTrigger>
          <TabsTrigger value="favorites">
            <Star aria-hidden />
            Favorites
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {logDate && (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm">
          Logging to <span className="font-medium">{logDate.label}</span>.{" "}
          <Link href="/log" className="underline underline-offset-2">
            Log to today instead
          </Link>
        </p>
      )}

      {stage.kind === "manual" ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Add it by hand</CardTitle>
            <CardDescription>Enter what you ate. Only a name and calories are required.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {stage.error && (
              <Alert role="alert">
                <TriangleAlert />
                <AlertTitle>The AI couldn&apos;t help this time</AlertTitle>
                <AlertDescription>
                  <span className="block">{stage.error}</span>
                  {retry && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="mt-2"
                      onClick={() => void analyze(retry.body, retry.source)}
                      disabled={saving}
                    >
                      <RotateCcw data-icon="inline-start" />
                      Try again
                    </Button>
                  )}
                </AlertDescription>
              </Alert>
            )}
            {photo && (
              <div className="relative">
                <MealPhoto url={photo.url} />
                <Button
                  variant="secondary"
                  size="icon-sm"
                  className="absolute top-2 right-2"
                  onClick={() => replacePhoto(null)}
                  disabled={saving}
                  aria-label="Don't save the photo"
                >
                  <X />
                </Button>
              </div>
            )}
            {editor}
            {saveFooter}
            {stage.error && !retry && (
              <Button variant="ghost" size="sm" onClick={() => setStage({ kind: "capture" })} disabled={saving} className="self-start">
                <RotateCcw data-icon="inline-start" />
                Try the AI again
              </Button>
            )}
          </CardContent>
        </Card>
      ) : mode === "favorites" ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Favorites</CardTitle>
            <CardDescription>Log a saved meal again in one tap. No AI needed.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <MealTypePicker value={mealType} onChange={setMealType} disabled={saving} />
            <FavoritesList
              favorites={favorites}
              onLog={logFromFavorite}
              onDelete={removeFavorite}
              busyId={busyFavorite}
              disabled={saving}
            />
          </CardContent>
        </Card>
      ) : mode === "photo" ? (
        <Card>
          <CardContent className="flex flex-col gap-3">
            {(
              [
                [cameraInput, true],
                [fileInput, false],
              ] as const
            ).map(([ref, camera]) => (
              <input
                key={camera ? "camera" : "file"}
                ref={ref}
                type="file"
                accept="image/*"
                capture={camera ? "environment" : undefined}
                className="sr-only"
                tabIndex={-1}
                aria-hidden
                onChange={(ev) => {
                  const file = ev.target.files?.[0];
                  ev.target.value = ""; // let the same file be picked again
                  if (file) void onPhotoChosen(file);
                }}
              />
            ))}
            {photo ? (
              <>
                <MealPhoto url={photo.url} />
                <div className="flex gap-2">
                  <Button className="flex-1" onClick={() => void analyzePhoto(photo.blob)}>
                    <Sparkles data-icon="inline-start" />
                    Estimate again
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label="Take another photo"
                    title="Take another photo"
                    onClick={() => cameraInput.current?.click()}
                  >
                    <Camera />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label="Choose another photo"
                    title="Choose another photo"
                    onClick={() => fileInput.current?.click()}
                  >
                    <ImagePlus />
                  </Button>
                </div>
              </>
            ) : (
              <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-4 rounded-lg border-2 border-dashed px-4 text-center text-muted-foreground">
                <Camera className="size-8" aria-hidden />
                <span className="text-xs">The AI lists each food with calories and macros.</span>
                <div className="flex w-full max-w-xs flex-col gap-2">
                  <Button onClick={() => cameraInput.current?.click()}>
                    <Camera data-icon="inline-start" />
                    Take photo
                  </Button>
                  <Button variant="outline" onClick={() => fileInput.current?.click()}>
                    <ImagePlus data-icon="inline-start" />
                    Choose photo
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="flex flex-col gap-3">
            <Label htmlFor="meal-text">What did you eat?</Label>
            <Textarea
              id="meal-text"
              value={text}
              maxLength={MAX_TEXT_CHARS}
              rows={4}
              placeholder="e.g. 2 scrambled eggs, a slice of sourdough toast with butter and a flat white"
              onChange={(ev) => {
                setText(ev.target.value);
                if (ev.target.value === "") setDictated(false);
              }}
            />
            {voiceError && (
              <p role="alert" className="text-sm text-destructive">
                {voiceError}
              </p>
            )}
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground tabular-nums">
                {text.length}/{MAX_TEXT_CHARS}
              </span>
              <div className="flex gap-2">
                <MicButton
                  onStart={() => {
                    voiceBase.current = text.trim();
                  }}
                  onText={(spoken) => {
                    const joined = voiceBase.current ? `${voiceBase.current} ${spoken}` : spoken;
                    setText(joined.slice(0, MAX_TEXT_CHARS));
                    if (spoken) setDictated(true);
                  }}
                  onError={setVoiceError}
                />
                <Button onClick={() => void analyzeText()} disabled={text.trim() === ""}>
                  <Sparkles data-icon="inline-start" />
                  Estimate
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {stage.kind === "manual" && favorites.length > 0 && (
        <section aria-labelledby="manual-favorites" className="flex flex-col gap-2">
          <h2 id="manual-favorites" className="text-sm font-medium">
            Or log a favorite as {MEAL_LABELS[mealType].toLowerCase()}
          </h2>
          <FavoritesList favorites={favorites} onLog={logFromFavorite} busyId={busyFavorite} disabled={saving} />
        </section>
      )}

      {stage.kind === "capture" && mode !== "favorites" && (
        <p className="text-xs text-muted-foreground">
          Photos and descriptions (typed or spoken) go to Google Gemini for the estimate. On the free tier Google may use them to
          improve its products. <Link href="/privacy" className="underline underline-offset-2">Privacy note</Link>
        </p>
      )}
    </div>
  );
}
