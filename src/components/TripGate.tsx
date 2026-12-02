"use client";

import { useTrip } from "./TripProvider";
import { createClient } from "@/lib/supabase/client";

export function signOut() {
  return createClient()
    .auth.signOut()
    .then(() => {
      window.location.href = "/login";
    });
}

/** Renders children only once the signed-in user is a confirmed trip member. */
export function TripGate({ children }: { children: React.ReactNode }) {
  const { status, error, email, reload } = useTrip();

  if (status === "loading") {
    return (
      <div className="flex min-h-dvh items-center justify-center text-stone-500">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-stone-300 border-t-brand" />
      </div>
    );
  }
  if (status === "signed-out") {
    if (typeof window !== "undefined") window.location.href = "/login";
    return null;
  }
  if (status === "not-member") {
    return (
      <Centered>
        <div className="text-5xl">🔒</div>
        <h1 className="mt-4 text-xl font-bold">You&apos;re not on this trip yet</h1>
        <p className="mt-2 text-stone-600">
          Ask someone already on the trip to add <b>{email}</b> under <b>Trip members</b>, then tap refresh.
        </p>
        <button onClick={() => reload()} className="mt-6 w-full rounded-xl bg-brand py-3 font-semibold text-white">
          Refresh
        </button>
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

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">{children}</div>;
}
