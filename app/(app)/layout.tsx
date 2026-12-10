import { Suspense } from "react";
import { AppHeader, AppHeaderFallback } from "@/components/app/app-header";

// Shell for the signed-in app. The bottom navigation joins it with the coach.
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <Suspense fallback={<AppHeaderFallback />}>
        <AppHeader />
      </Suspense>
      {children}
    </main>
  );
}
