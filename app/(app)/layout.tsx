import { Suspense } from "react";
import { AppHeader, AppHeaderFallback } from "@/components/app/app-header";
import { BottomNav, BottomNavFallback } from "@/components/app/bottom-nav";

// Shell for the signed-in app: the header with the progress bar, the page, and
// the bottom navigation. The page leaves room for the bar (--nav-h).
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[calc(var(--nav-h)+1.5rem)]">
        <Suspense fallback={<AppHeaderFallback />}>
          <AppHeader />
        </Suspense>
        {children}
      </main>
      <Suspense fallback={<BottomNavFallback />}>
        <BottomNav />
      </Suspense>
    </>
  );
}
