"use client";

// "Install app". Chrome and Edge fire beforeinstallprompt once per page load,
// often before the user reaches a page with the button, so InstallListener
// (in the root layout) keeps the event in a small store. Chrome only offers
// it after some engagement, and Safari never does, so the button falls back
// to step-by-step instructions for the user's platform.

import { Download, Share } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

let deferred: InstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/** Mounted once in the root layout; renders nothing. */
export function InstallListener() {
  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault(); // keep Chrome's mini-infobar away; the app offers its own button
      deferred = e as InstallPromptEvent;
      notify();
    };
    const onInstalled = () => {
      deferred = null;
      installed = true;
      notify();
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  return null;
}

type InstallState = "unknown" | "installed" | "prompt" | "manual";

/** "unknown" on the server and during hydration, so the markup matches. */
function useInstallState(): InstallState {
  return useSyncExternalStore(
    subscribe,
    () => (installed || isStandalone() ? "installed" : deferred ? "prompt" : "manual"),
    () => "unknown",
  );
}

async function promptInstall() {
  const event = deferred;
  if (!event) return;
  deferred = null; // a prompt can only be shown once
  notify();
  await event.prompt();
  await event.userChoice;
}

type Platform = "ios" | "android" | "desktop";
function platform(): Platform {
  const ua = navigator.userAgent;
  if (/iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  return /Android/.test(ua) ? "android" : "desktop";
}

const STEPS: Record<Platform, React.ReactNode> = {
  android: (
    <>
      In Chrome, tap the <strong>⋮</strong> menu at the top right, then <strong>Install app</strong> (or{" "}
      <strong>Add to Home screen</strong>).
    </>
  ),
  ios: (
    <>
      In Safari, tap <Share className="inline size-4 align-text-bottom" aria-label="Share" />{" "}
      <strong>Share</strong>, then <strong>Add to Home Screen</strong>.
    </>
  ),
  desktop: (
    <>
      In Chrome or Edge, click the install icon at the right end of the address bar, or open the{" "}
      <strong>⋮</strong> menu and choose <strong>Install</strong>.
    </>
  ),
};

/** For Settings: always usable, with instructions when the browser can't prompt. */
export function InstallCard() {
  const state = useInstallState();
  const [showSteps, setShowSteps] = useState(false);

  if (state === "unknown") return null;
  if (state === "installed") {
    return <p className="text-sm text-muted-foreground">You&apos;re using the installed app.</p>;
  }
  return (
    <div className="flex flex-col items-start gap-3">
      <p className="text-sm text-muted-foreground">
        Add Workout App to your home screen. It opens full screen, like any other app.
      </p>
      <Button
        type="button"
        variant="outline"
        aria-expanded={state === "manual" ? showSteps : undefined}
        onClick={() => (state === "prompt" ? void promptInstall() : setShowSteps((s) => !s))}
      >
        <Download data-icon="inline-start" />
        Install app
      </Button>
      {state === "manual" && showSteps && (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm">{STEPS[platform()]}</p>
      )}
    </div>
  );
}

/** For the header: shows only when the browser can install in one tap. */
export function InstallHeaderButton() {
  const state = useInstallState();
  if (state !== "prompt") return null;
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-label="Install app"
      title="Install app"
      onClick={() => void promptInstall()}
    >
      <Download />
    </Button>
  );
}
