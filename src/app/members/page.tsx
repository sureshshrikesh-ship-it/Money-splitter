"use client";

import Link from "next/link";
import { useState } from "react";
import { TripGate } from "@/components/TripGate";
import { useTrip } from "@/components/TripProvider";
import { Avatar } from "@/components/Avatar";
import { createClient } from "@/lib/supabase/client";

const EMOJIS = ["😎", "🥘", "🍷", "⚽", "🏖️", "🎸", "🌞", "🦜", "🐙", "🙂"];

export default function MembersPage() {
  return (
    <TripGate>
      <Members />
    </TripGate>
  );
}

function Members() {
  const { me, members, reload } = useTrip();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await createClient()
      .from("members")
      .insert({ name: name.trim(), email: email.trim().toLowerCase(), emoji: EMOJIS[members.length % EMOJIS.length] });
    if (error) setError(error.message.includes("duplicate") ? "That email is already on the trip." : error.message);
    else {
      setName("");
      setEmail("");
      await reload();
    }
    setBusy(false);
  }

  async function update(id: string, patch: { name?: string; emoji?: string }) {
    await createClient().from("members").update(patch).eq("id", id);
    reload();
  }

  return (
    <main className="px-4 pb-16 pt-4">
      <header className="flex items-center justify-between">
        <Link href="/" className="py-2 pr-4 text-stone-600">← Back</Link>
        <h1 className="font-semibold">Trip members</h1>
        <span className="w-14" />
      </header>

      <ul className="mt-6 divide-y divide-stone-100 rounded-2xl bg-white ring-1 ring-stone-200">
        {members.map((m, i) => (
          <li key={m.id} className="flex items-center gap-3 px-4 py-3">
            <button
              onClick={() => update(m.id, { emoji: EMOJIS[(EMOJIS.indexOf(m.emoji) + 1) % EMOJIS.length] })}
              aria-label="Change emoji"
              title="Tap to change"
            >
              <Avatar member={m} index={i} />
            </button>
            <div className="min-w-0 flex-1">
              <input
                defaultValue={m.name}
                onBlur={(e) => e.target.value.trim() && e.target.value !== m.name && update(m.id, { name: e.target.value.trim() })}
                className="w-full bg-transparent font-medium outline-none"
                aria-label="Name"
              />
              <p className="truncate text-xs text-stone-500">{m.email}{m.id === me?.id ? " · you" : ""}</p>
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-2 px-1 text-xs text-stone-500">Tap an avatar to change it, or a name to edit it.</p>

      <h2 className="mt-8 mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-stone-500">Add a traveller</h2>
      <form onSubmit={add} className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-stone-200">
        <input required placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-lg bg-stone-100 px-3 py-2 outline-none" />
        <input required type="email" placeholder="Email they'll sign in with" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-lg bg-stone-100 px-3 py-2 outline-none" />
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <button disabled={busy} className="w-full rounded-xl bg-brand py-2.5 font-semibold text-white disabled:opacity-50">Add to trip</button>
        <p className="text-xs text-stone-500">They then open the app, tap &quot;Create account&quot; with this same email, and they&apos;re in.</p>
      </form>
    </main>
  );
}
