import { iconResponse } from "@/lib/pwa/icon";

// Home-screen icon for iOS. iOS rounds the corners itself, so the square is full-bleed.
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return iconResponse(180, { maskable: true });
}
