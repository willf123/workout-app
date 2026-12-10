import Link from "next/link";

// Centered single-column shell for sign-up, log-in and password pages.
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col gap-6 px-4 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]">
      <Link href="/" className="self-start text-sm font-semibold tracking-tight">
        Workout App
      </Link>
      {children}
    </main>
  );
}
