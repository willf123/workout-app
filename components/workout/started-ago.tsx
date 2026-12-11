"use client";

import { useSyncExternalStore } from "react";

// "12 min ago", computed in the browser so the server render (which has no
// reliable "now" for the user) shows the clock time instead.
const subscribe = (cb: () => void) => {
  const id = setInterval(cb, 30_000);
  return () => clearInterval(id);
};

export function StartedAgo({ at }: { at: string }) {
  const minute = useSyncExternalStore(
    subscribe,
    () => Math.floor(Date.now() / 60_000),
    () => null,
  );
  if (minute == null) return <>recently</>;
  const mins = Math.max(0, minute - Math.floor(new Date(at).getTime() / 60_000));
  if (mins < 1) return <>just now</>;
  if (mins < 60) return <>{mins} min ago</>;
  const h = Math.floor(mins / 60);
  return <>{h === 1 ? "1 hour ago" : `${h} hours ago`}</>;
}
