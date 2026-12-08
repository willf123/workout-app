// Photo sizing for on-device compression. Pure, so it's unit-tested.

/** Longest side of a compressed meal photo, in pixels. */
export const PHOTO_MAX_SIDE = 1024;

/** Compressed photos above this are re-encoded at lower quality. */
export const PHOTO_TARGET_BYTES = 300 * 1024;

/** What the save action accepts: well under the 1 MB server action body limit. */
export const PHOTO_MAX_SAVE_BYTES = 900 * 1024;

/**
 * Scales width × height down so the longer side is at most `max`, keeping the
 * aspect ratio. Never scales up. Each side is at least 1 px.
 */
export function fitWithin(width: number, height: number, max = PHOTO_MAX_SIDE) {
  if (!(width > 0 && height > 0)) throw new RangeError("image has no size");
  const scale = Math.min(1, max / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}
