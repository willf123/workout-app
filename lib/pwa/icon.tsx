import { ImageResponse } from "next/og";
import { ICON_BG } from "./theme";

// The app icon: a white dumbbell on near-black, drawn with plain boxes so it
// renders at build time without image files. Maskable icons keep the art in
// the middle 60%, since launchers crop to circles and squircles.

export function iconResponse(size: number, { maskable = false } = {}) {
  const art = size * (maskable ? 0.6 : 0.78);
  const u = art / 20; // the dumbbell is 20 units wide
  const plate = (w: number, h: number) => (
    <div style={{ width: w * u, height: h * u, background: "white", borderRadius: u * 0.8 }} />
  );
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: ICON_BG,
          borderRadius: maskable ? 0 : size * 0.22,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: u * 0.6 }}>
          {plate(2, 7)}
          {plate(2.2, 11)}
          <div style={{ width: u * 6.4, height: u * 1.8, background: "white", borderRadius: u * 0.5 }} />
          {plate(2.2, 11)}
          {plate(2, 7)}
        </div>
      </div>
    ),
    { width: size, height: size },
  );
}
