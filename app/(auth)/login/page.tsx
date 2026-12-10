import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/auth-forms";
import { Skeleton } from "@/components/ui/skeleton";
import { authErrorMessage, safeNext } from "@/lib/auth/forms";
import { getViewer } from "@/lib/supabase/session";

export const metadata: Metadata = { title: "Log in" };

type SearchParams = Promise<{ error?: string; next?: string }>;

export default function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Log in</h1>
      <Suspense fallback={<Skeleton className="h-80" />}>
        <Login searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Login({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const [viewer, params] = await Promise.all([getViewer(), searchParams]);
  return (
    <LoginForm
      isGuest={viewer?.isGuest ?? false}
      next={safeNext(params.next)}
      initialError={params.error ? authErrorMessage({ code: params.error }) : null}
    />
  );
}
