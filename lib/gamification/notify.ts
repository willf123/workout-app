// Tells the progress bar to fetch the latest XP. For saves that don't
// navigate (navigation already triggers a refresh).

export const PROGRESS_REFRESH_EVENT = "progress:refresh";

export function refreshProgress() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(PROGRESS_REFRESH_EVENT));
}
