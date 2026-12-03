"use client";

import Link from "next/link";
import { useGroup } from "./GroupProvider";
import { createClient } from "@/lib/supabase/client";

export function signOut() {
  return createClient()
    .auth.signOut()
    .then(() => {
      window.location.href = "/login";
    });
}

export function Spinner() {
  return (
    <div className="flex min-h-dvh items-center justify-center text-stone-500">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-stone-300 border-t-brand" />
    </div>
  );
}

/** Renders children only once the signed-in user is a member of the group. */
export function GroupGate({ children }: { children: React.ReactNode }) {
  const { status, error, reload } = useGroup();

  if (status === "loading") return <Spinner />;
  if (status === "signed-out") {
    if (typeof window !== "undefined") window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
    return null;
  }
  if (status === "not-member") {
    return (
      <Centered>
        <div className="text-5xl">🔒</div>
        <h1 className="mt-4 text-xl font-bold">You&apos;re not in this group</h1>
        <p className="mt-2 text-stone-600">Ask someone in the group to send you its invite link, then open it to join.</p>
        <Link href="/" className="mt-6 w-full rounded-xl bg-brand py-3 font-semibold text-white">
          Go to my groups
        </Link>
        <button onClick={signOut} className="mt-3 w-full py-2 text-stone-500">
          Sign out
        </button>
      </Centered>
    );
  }
  if (status === "error") {
    return (
      <Centered>
        <div className="text-5xl">⚠️</div>
        <h1 className="mt-4 text-xl font-bold">Something went wrong</h1>
        <p className="mt-2 break-words text-stone-600">{error}</p>
        <button onClick={() => reload()} className="mt-6 w-full rounded-xl bg-brand py-3 font-semibold text-white">
          Try again
        </button>
      </Centered>
    );
  }
  return <>{children}</>;
}

export function Centered({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">{children}</div>;
}
