// Browser only: shrinks a camera photo to a ~1024 px JPEG before upload.
// Decoding through createImageBitmap also applies EXIF rotation and turns
// formats the server doesn't accept (HEIC on iPhone, for example) into JPEG
// wherever the browser can decode them.

import { fitWithin, PHOTO_MAX_SIDE, PHOTO_TARGET_BYTES } from "./fit";

export class PhotoReadError extends Error {
  constructor() {
    super("We couldn't read that photo. Try a JPEG or PNG, or describe the meal instead.");
    this.name = "PhotoReadError";
  }
}

const QUALITIES = [0.82, 0.7, 0.55];

export async function compressPhoto(file: Blob): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new PhotoReadError();
  }

  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height, PHOTO_MAX_SIDE);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new PhotoReadError();
    // JPEG has no transparency: paint PNG cut-outs onto white, not black.
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);

    let blob: Blob | null = null;
    for (const quality of QUALITIES) {
      blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", quality),
      );
      if (blob && blob.size <= PHOTO_TARGET_BYTES) break;
    }
    if (!blob) throw new PhotoReadError();
    return blob;
  } catch (err) {
    throw err instanceof PhotoReadError ? err : new PhotoReadError();
  } finally {
    bitmap.close();
  }
}
