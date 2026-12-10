import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { SignupForm } from "@/components/auth/auth-forms";
import { Skeleton } from "@/components/ui/skeleton";
import { authErrorMessage } from "@/lib/auth/forms";
import { getViewer } from "@/lib/supabase/session";

export const metadata: Metadata = { title: "Create account" };

type SearchParams = Promise<{ error?: string }>;

export default function SignupPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Create your account</h1>
        <p className="text-sm text-muted-foreground">Save your meals and pick up on any device.</p>
      </div>
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Signup searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Signup({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const [viewer, params] = await Promise.all([getViewer(), searchParams]);
  const isGuest = viewer?.isGuest ?? false;
  return (
    <>
      {isGuest && (
        <p className="-mt-2 rounded-lg bg-muted px-3 py-2 text-sm">
          Everything you logged in the demo comes with you. The sample week is removed.
        </p>
      )}
      <SignupForm isGuest={isGuest} initialError={params.error ? authErrorMessage({ code: params.error }) : null} />
    </>
  );
}
