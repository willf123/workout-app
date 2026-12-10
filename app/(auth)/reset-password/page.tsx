import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ResetPasswordForm } from "@/components/auth/auth-forms";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getViewer } from "@/lib/supabase/session";

export const metadata: Metadata = { title: "Choose a password" };

type SearchParams = Promise<{ first?: string }>;

// Reached from a recovery link (via /auth/callback, which signs the user in),
// or by a converted guest whose password couldn't be set before confirming.
export default function ResetPasswordPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Skeleton className="h-64" />}>
      <Reset searchParams={searchParams} />
    </Suspense>
  );
}

async function Reset({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const [viewer, params] = await Promise.all([getViewer(), searchParams]);
  const first = params.first === "1";

  if (!viewer || viewer.isGuest) {
    return (
      <>
        <h1 className="text-2xl font-semibold tracking-tight">Link expired</h1>
        <p className="text-sm text-muted-foreground">
          This page needs a fresh link from your email. Request a new one and open it in this browser.
        </p>
        <Button asChild>
          <Link href="/forgot-password">Send a new link</Link>
        </Button>
      </>
    );
  }

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{first ? "Choose a password" : "Choose a new password"}</h1>
        {first && (
          <p className="text-sm text-muted-foreground">Your email is confirmed. Set a password to log in with it.</p>
        )}
      </div>
      <ResetPasswordForm first={first} />
    </>
  );
}
