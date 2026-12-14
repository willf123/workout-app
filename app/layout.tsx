import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { InstallListener } from "@/components/app/install";
import { OfflineBanner } from "@/components/app/offline-banner";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Workout App",
  description:
    "AI food logging, workout tracking and an AI fitness coach. A portfolio project by William Fiore.",
  applicationName: "Workout App",
  appleWebApp: { capable: true, title: "Workout", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      // next-themes sets the class before hydration, so the attributes differ.
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col">
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <TooltipProvider>{children}</TooltipProvider>
          {/* Above the bottom navigation on pages that show it (--nav-offset is 0 elsewhere). */}
          <Toaster
            offset={{ bottom: "calc(var(--nav-offset) + 24px)" }}
            mobileOffset={{ bottom: "calc(var(--nav-offset) + 16px)" }}
          />
          <OfflineBanner />
          <InstallListener />
        </ThemeProvider>
      </body>
    </html>
  );
}
