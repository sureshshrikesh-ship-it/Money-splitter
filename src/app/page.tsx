"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { CURRENCIES } from "@/lib/money";
import { Centered, Spinner, signOut } from "@/components/GroupGate";
import type { Group } from "@/lib/types";

const GROUP_EMOJIS = ["✈️", "🏖️", "🏔️", "🏠", "🍕", "🎉", "🚗", "⚽"];

type Row = Group & { member_count: number };

export default function GroupsHome() {
  const router = useRouter();
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [groups, setGroups] = useState<Row[]>([]);
  const [userName, setUserName] = useState("");
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState(GROUP_EMOJIS[0]);
  const [currency, setCurrency] = useState("EUR");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    let supabase: ReturnType<typeof createClient>;
    try {
      supabase = createClient();
    } catch (e) {
      setError((e as Error).message);
      setState("error");
      return;
    }
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) {
      window.location.href = "/login";
      return;
    }
    setUserName((u.user.user_metadata?.name as string | undefined) ?? "");
    const { data, error } = await supabase
      .from("groups")
      .select("*, members(count)")
      .order("created_at", { ascending: false });
    if (error) {
      setError(error.message);
      setState("error");
      return;
    }
    const rows = (data as (Group & { members: { count: number }[] })[]).map((g) => ({
      ...g,
      member_count: g.members?.[0]?.count ?? 0,
    }));
    setGroups(rows);
    setCreating(rows.length === 0);
    setState("ready");
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { data, error } = await createClient().rpc("create_group", {
      p_name: name.trim(),
      p_emoji: emoji,
      p_currency: currency,
      p_display_name: userName,
    });
    if (error) {
      setError(error.message);
      setBusy(false);
      return;
    }
    router.push(`/g/${data}/members`);
  }

  if (state === "loading") return <Spinner />;
  if (state === "error")
    return (
      <Centered>
        <div className="text-5xl">⚠️</div>
        <h1 className="mt-4 text-xl font-bold">Something went wrong</h1>
        <p className="mt-2 break-words text-stone-600">{error}</p>
        <button onClick={() => load()} className="mt-6 w-full rounded-xl bg-brand py-3 font-semibold text-white">
          Try again
        </button>
      </Centered>
    );

  return (
    <main className="px-4 pb-16 pt-4">
      <header className="flex items-center justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-brand">Splitter</p>
          <h1 className="text-xl font-bold">Your groups</h1>
        </div>
        <button onClick={signOut} className="py-2 pl-4 text-sm text-stone-500">
          Sign out
        </button>
      </header>

      {groups.length > 0 && (
        <ul className="mt-6 space-y-2">
          {groups.map((g) => (
            <li key={g.id}>
              <Link
                href={`/g/${g.id}`}
                className="flex items-center gap-3 rounded-2xl bg-white p-4 ring-1 ring-stone-200 active:bg-stone-50"
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-orange-50 text-2xl">{g.emoji}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{g.name}</span>
                  <span className="block text-xs text-stone-500">
                    {g.member_count} {g.member_count === 1 ? "person" : "people"} · {g.currency}
                  </span>
                </span>
                <span className="text-stone-400">›</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {creating ? (
        <form onSubmit={create} className="mt-6 space-y-4 rounded-2xl bg-white p-4 ring-1 ring-stone-200">
          <h2 className="font-semibold">{groups.length === 0 ? "Create your first group" : "New group"}</h2>
          <input
            required
            autoFocus
            maxLength={60}
            placeholder="e.g. Lisbon weekend, Flat 4B, Ski trip"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-lg bg-stone-100 px-3 py-2.5 outline-none"
            aria-label="Group name"
          />
          <div className="flex flex-wrap gap-1.5">
            {GROUP_EMOJIS.map((em) => (
              <button
                type="button"
                key={em}
                onClick={() => setEmoji(em)}
                className={`h-10 w-10 rounded-lg text-xl ${emoji === em ? "bg-orange-100 ring-2 ring-brand" : "bg-stone-100"}`}
              >
                {em}
              </button>
            ))}
          </div>
          <label className="flex items-center justify-between">
            <span className="text-stone-600">Currency</span>
            <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="rounded-lg bg-stone-100 px-2 py-1.5">
              {CURRENCIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <div className="flex gap-2">
            {groups.length > 0 && (
              <button type="button" onClick={() => setCreating(false)} className="rounded-xl px-4 py-3 text-stone-600 ring-1 ring-stone-300">
                Cancel
              </button>
            )}
            <button disabled={busy || !name.trim()} className="flex-1 rounded-xl bg-brand py-3 font-semibold text-white disabled:opacity-50">
              {busy ? "Creating…" : "Create group"}
            </button>
          </div>
          <p className="text-xs text-stone-500">Next you&apos;ll get a link to invite your friends.</p>
        </form>
      ) : (
        <button
          onClick={() => setCreating(true)}
          className="mt-4 w-full rounded-2xl border-2 border-dashed border-stone-300 py-4 font-semibold text-stone-600"
        >
          + New group
        </button>
      )}

      <p className="mt-6 px-1 text-center text-xs text-stone-500">Got an invite link from a friend? Just open it to join their group.</p>
    </main>
  );
}
