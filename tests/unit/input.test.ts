import { describe, expect, it } from "vitest";
import { MAX_PHOTO_BYTES, readAnalyzeForm, sniffImageType } from "@/lib/ai/input";

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
const WEBP = new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 ");

const form = (fields: Record<string, string | Blob>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.append(k, v);
  return f;
};

describe("sniffImageType", () => {
  it("recognizes JPEG, PNG and WebP by their magic bytes", () => {
    expect(sniffImageType(JPEG)).toBe("image/jpeg");
    expect(sniffImageType(PNG)).toBe("image/png");
    expect(sniffImageType(WEBP)).toBe("image/webp");
  });

  it("rejects anything else", () => {
    expect(sniffImageType(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
    expect(sniffImageType(new TextEncoder().encode("GIF89a"))).toBeNull();
    expect(sniffImageType(new Uint8Array())).toBeNull();
  });
});

describe("readAnalyzeForm", () => {
  it("accepts a photo and uses the sniffed type, not the claimed one", async () => {
    const result = await readAnalyzeForm(form({ photo: new Blob([PNG], { type: "image/jpeg" }) }));
    expect(result.ok && result.request).toMatchObject({ kind: "photo", mimeType: "image/png" });
  });

  it("rejects a non-image file even if it claims to be one", async () => {
    const result = await readAnalyzeForm(
      form({ photo: new Blob(["<html>"], { type: "image/jpeg" }) }),
    );
    expect(result.ok).toBe(false);
  });

  it("rejects photos over the size limit", async () => {
    const big = new Uint8Array(MAX_PHOTO_BYTES + 1);
    big.set(JPEG);
    const result = await readAnalyzeForm(form({ photo: new Blob([big]) }));
    expect(result).toMatchObject({ ok: false, message: expect.stringContaining("too large") });
  });

  it("accepts a trimmed text description", async () => {
    const result = await readAnalyzeForm(form({ text: "  2 eggs and toast  " }));
    expect(result.ok && result.request).toEqual({ kind: "text", text: "2 eggs and toast" });
  });

  it("rejects descriptions over 1000 characters", async () => {
    const result = await readAnalyzeForm(form({ text: "a".repeat(1001) }));
    expect(result.ok).toBe(false);
  });

  it("requires exactly one of photo or text", async () => {
    expect((await readAnalyzeForm(form({}))).ok).toBe(false);
    expect((await readAnalyzeForm(form({ text: "   " }))).ok).toBe(false);
    expect(
      (await readAnalyzeForm(form({ text: "eggs", photo: new Blob([JPEG]) }))).ok,
    ).toBe(false);
  });
});
