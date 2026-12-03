"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Centered, Spinner } from "@/components/GroupGate";

type Preview = { name: string; emoji: string; member_count: number };

export default function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const [state, setState] = useState<"loading" | "ready" | "invalid" | "error">("loading");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      let supabase: ReturnType<typeof createClient>;
      try {
        supabase = createClient();
      } catch (e) {
        setError((e as Error).message);
        setState("error");
        return;
      }
      const [{ data: u }, { data, error }] = await Promise.all([
        supabase.auth.getUser(),
        supabase.rpc("invite_preview", { p_code: code }),
      ]);
      if (error) {
        setError(error.message);
        setState("error");
        return;
      }
      const row = (data as Preview[] | null)?.[0];
      if (!row) {
        setState("invalid");
        return;
      }
      setPreview(row);
      setSignedIn(!!u.user);
      setDisplayName((u.user?.user_metadata?.name as string | undefined) ?? "");
      setState("ready");
    })();
  }, [code]);

  async function join() {
    setBusy(true);
    setError(null);
    const { data, error } = await createClient().rpc("join_group", { p_code: code, p_display_name: displayName });
    if (error) {
      setError(error.message);
      setBusy(false);
      return;
    }
    window.location.href = `/g/${data}`;
  }

  if (state === "loading") return <Spinner />;
  if (state === "invalid" || state === "error")
    return (
      <Centered>
        <div className="text-5xl">🔗</div>
        <h1 className="mt-4 text-xl font-bold">{state === "invalid" ? "This invite link doesn't work" : "Something went wrong"}</h1>
        <p className="mt-2 text-stone-600">
          {state === "invalid" ? "It may have been replaced by a newer link. Ask your friend to send it again." : error}
        </p>
        <Link href="/" className="mt-6 w-full rounded-xl bg-brand py-3 font-semibold text-white">
          Go to my groups
        </Link>
      </Centered>
    );

  const next = encodeURIComponent(`/join/${code}`);
  return (
    <Centered>
      <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-orange-50 text-4xl ring-1 ring-orange-200">
        {preview!.emoji}
      </div>
      <p className="mt-5 text-sm text-stone-500">You&apos;re invited to join</p>
      <h1 className="mt-1 text-2xl font-bold">{preview!.name}</h1>
      <p className="mt-1 text-sm text-stone-500">
        {preview!.member_count} {preview!.member_count === 1 ? "person" : "people"} splitting expenses
      </p>

      {signedIn ? (
        <div className="mt-8 w-full space-y-3">
          <input
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Your name in this group"
            className="w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-center outline-none focus:border-brand"
            aria-label="Your name"
          />
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <button onClick={join} disabled={busy} className="w-full rounded-xl bg-brand py-3 font-semibold text-white disabled:opacity-60">
            {busy ? "Joining…" : "Join group"}
          </button>
        </div>
      ) : (
        <div className="mt-8 w-full space-y-3">
          <Link href={`/login?mode=signup&next=${next}`} className="block w-full rounded-xl bg-brand py-3 font-semibold text-white">
            Create an account to join
          </Link>
          <Link href={`/login?next=${next}`} className="block w-full rounded-xl py-3 font-semibold text-stone-800 ring-1 ring-stone-300">
            I already have an account
          </Link>
        </div>
      )}
    </Centered>
  );
}
