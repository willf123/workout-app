import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";
import { signOut } from "@/app/(auth)/actions";
import { OnboardingFlow } from "@/components/onboarding/onboarding-flow";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { unitsForLocale } from "@/lib/units";

export const metadata: Metadata = { title: "Set up your profile" };

// proxy.ts sends every signed-in user without a finished profile here,
// including guests who just created an account, and keeps everyone else out.
export default function OnboardingPage() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col gap-8 px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <span className="text-sm font-semibold tracking-tight">Workout App</span>
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <Flow />
      </Suspense>
      <form action={signOut} className="mt-auto text-center">
        <Button type="submit" variant="link" size="sm" className="text-muted-foreground">
          Sign out
        </Button>
      </form>
    </main>
  );
}

/** Units preselected from the browser's language: imperial for en-US. */
async function Flow() {
  const language = (await headers()).get("accept-language")?.split(",")[0]?.split(";")[0]?.trim();
  return <OnboardingFlow initialUnits={unitsForLocale(language)} />;
}
