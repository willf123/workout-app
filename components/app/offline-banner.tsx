"use client";

import { WifiOff } from "lucide-react";
import { useSyncExternalStore } from "react";

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** A strip at the bottom of the screen while the device is offline. */
export function OfflineBanner() {
  // Online on the server and during hydration, so the markup always matches.
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-(--nav-offset) z-50 flex justify-center">
      {!online && (
        <p className="mx-4 mb-[max(1rem,calc(env(safe-area-inset-bottom)-var(--nav-offset)))] flex items-center gap-2 rounded-full bg-foreground px-4 py-2 text-sm text-background shadow-lg">
          <WifiOff className="size-4" aria-hidden />
          You&apos;re offline. Changes can&apos;t be saved until you reconnect.
        </p>
      )}
    </div>
  );
}
