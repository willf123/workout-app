import { iconResponse } from "@/lib/pwa/icon";

// PWA icon, rendered once at build time.
export function GET() {
  return iconResponse(512, { maskable: true });
}
