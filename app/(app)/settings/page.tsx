import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { InstallCard } from "@/components/app/install";
import { EatbackSetting } from "@/components/settings/eatback-setting";
import { SettingsForm } from "@/components/settings/settings-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { sameTargets } from "@/lib/nutrition/tdee";
import { calculatedFor, loadProfile } from "@/lib/profile/server";
import { getSession, userToday } from "@/lib/supabase/session";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
      <Card>
        <CardHeader>
          <CardTitle>Install the app</CardTitle>
        </CardHeader>
        <CardContent>
          <InstallCard />
        </CardContent>
      </Card>
      <Suspense fallback={<Skeleton className="h-[60vh] w-full" />}>
        <Settings />
      </Suspense>
    </>
  );
}

async function Settings() {
  await connection();
  const session = await getSession();
  if (!session) redirect("/login?next=%2Fsettings");
  const { today } = await userToday(session);
  const p = await loadProfile(session, today);
  const calculated = p && calculatedFor(p);
  // proxy.ts already sends unfinished profiles to onboarding; this covers a
  // profile that lost a field some other way.
  if (!p || !calculated || !p.gender || !p.formula || p.age == null || p.heightCm == null || p.weightKg == null || !p.activity || !p.goal) {
    redirect("/onboarding");
  }
  const targets = p.targets ?? calculated;

  return (
    <>
      <SettingsForm
        initial={{
          units: p.units,
          gender: p.gender,
          formula: p.formula,
          age: p.age,
          heightCm: p.heightCm,
          weightKg: p.weightKg,
          activity: p.activity,
          goal: p.goal,
          targets,
          targetsOverridden: p.targetsOverridden,
          suggested: p.targetsOverridden && !sameTargets(targets, calculated) ? calculated : null,
        }}
      />
      <Card id="eatback" className="scroll-mt-20">
        <CardHeader>
          <CardTitle>Exercise calories</CardTitle>
          <CardDescription>
            How much of what you burn is added to your daily calorie goal. Burn estimates tend to run high, so half is
            the default.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <EatbackSetting initial={p.eatbackPct} />
        </CardContent>
      </Card>
    </>
  );
}
