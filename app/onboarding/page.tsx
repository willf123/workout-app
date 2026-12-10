import { Wrench } from "lucide-react";
import type { Metadata } from "next";
import { signOut } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Set up your profile" };

// Placeholder until the onboarding steps land (Phase 6). proxy.ts sends every
// signed-in user without a finished profile here, including converted guests.
export default function OnboardingPage() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-4 px-4 py-8 text-center">
      <Wrench className="mx-auto size-8 text-muted-foreground" aria-hidden />
      <h1 className="text-2xl font-semibold tracking-tight">Your account is ready</h1>
      <p className="text-sm text-muted-foreground">
        Profile setup (units, body stats and your calorie targets) is coming in the next update. Your meals are
        saved; check back soon.
      </p>
      <form action={signOut}>
        <Button variant="outline" type="submit">
          Sign out
        </Button>
      </form>
    </main>
  );
}
