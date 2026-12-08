// Validates what the client sends to /api/analyze. Pure, so it's unit-tested.

export const MAX_PHOTO_BYTES = 4 * 1024 * 1024; // under Vercel's 4.5 MB body limit
export const MAX_TEXT_CHARS = 1000;

export type ImageType = "image/jpeg" | "image/png" | "image/webp";

/** Identifies an image from its first bytes. The browser's claimed type isn't trusted. */
export function sniffImageType(bytes: Uint8Array): ImageType | null {
  const at = (i: number) => bytes[i];
  if (bytes.length >= 3 && at(0) === 0xff && at(1) === 0xd8 && at(2) === 0xff) return "image/jpeg";
  if (
    bytes.length >= 8 &&
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((b, i) => at(i) === b)
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.subarray(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.subarray(8, 12)) === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

export type AnalyzeRequest =
  | { kind: "photo"; data: Uint8Array; mimeType: ImageType }
  | { kind: "text"; text: string };

export type InputCheck = { ok: true; request: AnalyzeRequest } | { ok: false; message: string };

/**
 * Accepts exactly one of: a `photo` file (JPEG, PNG or WebP, up to 4 MB) or a
 * `text` description (1-1000 characters).
 */
export async function readAnalyzeForm(form: FormData): Promise<InputCheck> {
  const photo = form.get("photo");
  const text = form.get("text");
  const hasPhoto = photo instanceof Blob && photo.size > 0;
  const hasText = typeof text === "string" && text.trim() !== "";

  if (hasPhoto === hasText) {
    return { ok: false, message: "Send either a photo or a description of the meal." };
  }

  if (hasPhoto) {
    if (photo.size > MAX_PHOTO_BYTES) {
      return { ok: false, message: "That photo is too large. Try a smaller one." };
    }
    const data = new Uint8Array(await photo.arrayBuffer());
    const mimeType = sniffImageType(data);
    if (!mimeType) {
      return { ok: false, message: "That file isn't a JPEG, PNG or WebP image." };
    }
    return { ok: true, request: { kind: "photo", data, mimeType } };
  }

  const description = (text as string).trim();
  if (description.length > MAX_TEXT_CHARS) {
    return { ok: false, message: `Keep the description under ${MAX_TEXT_CHARS} characters.` };
  }
  return { ok: true, request: { kind: "text", text: description } };
}
