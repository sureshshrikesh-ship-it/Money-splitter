"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useGroup } from "@/components/GroupProvider";
import { Avatar } from "@/components/Avatar";
import { createClient } from "@/lib/supabase/client";
import { CURRENCIES } from "@/lib/money";

const EMOJIS = ["😎", "🥘", "🍷", "⚽", "🏖️", "🎸", "🌞", "🦜", "🐙", "🙂"];
const GROUP_EMOJIS = ["✈️", "🏖️", "🏔️", "🏠", "🍕", "🎉", "🚗", "⚽", "🎿", "🇪🇸", "💼", "❤️"];

export default function Members() {
  const { me, members, reload, group, base, expenses, splits, settlements } = useGroup();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);

  if (!group) return null;
  const link = `${origin}/join/${group.invite_code}`;
  const canShare = typeof navigator !== "undefined" && "share" in navigator;
  const used = (id: string) =>
    expenses.some((e) => e.paid_by === id) ||
    splits.some((s) => s.member_id === id && s.share_cents > 0) ||
    settlements.some((s) => s.from_member === id || s.to_member === id);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copy this link", link);
    }
  }

  async function share() {
    try {
      await navigator.share({ title: `Join ${group!.name}`, text: `Join "${group!.name}" to split expenses with me`, url: link });
    } catch {
      // Share sheet closed.
    }
  }

  async function newLink() {
    if (!window.confirm("Make a new invite link? The current link will stop working.")) return;
    const { error } = await createClient().rpc("reset_invite_code", { p_group: group!.id });
    if (error) setError(error.message);
    await reload();
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await createClient()
      .from("members")
      .insert({
        group_id: group!.id,
        name: name.trim(),
        email: email.trim() ? email.trim().toLowerCase() : null,
        emoji: EMOJIS[members.length % EMOJIS.length],
      });
    if (error) setError(error.message.includes("duplicate") ? "That email is already in the group." : error.message);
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

  async function remove(id: string, who: string) {
    if (!window.confirm(`Remove ${who} from the group?`)) return;
    const { error } = await createClient().from("members").delete().eq("id", id);
    if (error) setError(error.message);
    reload();
  }

  async function updateGroup(patch: { name?: string; emoji?: string; currency?: string }) {
    const { error } = await createClient().from("groups").update(patch).eq("id", group!.id);
    if (error) setError(error.message);
    reload();
  }

  async function leave() {
    if (!window.confirm(`Leave "${group!.name}"? Your expenses stay in the group. You can rejoin with the invite link.`)) return;
    const { error } = await createClient().rpc("leave_group", { p_group: group!.id });
    if (error) {
      setError(error.message);
      return;
    }
    window.location.href = "/";
  }

  return (
    <main className="px-4 pb-16 pt-4">
      <header className="flex items-center justify-between">
        <Link href={base} className="py-2 pr-4 text-stone-600">← Back</Link>
        <h1 className="font-semibold">Members &amp; invite</h1>
        <span className="w-14" />
      </header>

      {/* Invite link */}
      <section className="mt-6 rounded-2xl bg-white p-4 ring-1 ring-stone-200">
        <h2 className="font-semibold">Invite friends</h2>
        <p className="mt-1 text-sm text-stone-600">
          Send this link. They sign in (or create an account) and they&apos;re in the group.
        </p>
        <div className="mt-3 truncate rounded-lg bg-stone-100 px-3 py-2 font-mono text-xs text-stone-700">{link}</div>
        <div className="mt-3 flex gap-2">
          <button onClick={copy} className="flex-1 rounded-xl bg-brand py-2.5 font-semibold text-white">
            {copied ? "Copied ✓" : "Copy link"}
          </button>
          {canShare && (
            <button onClick={share} className="flex-1 rounded-xl py-2.5 font-semibold text-stone-800 ring-1 ring-stone-300">
              Share…
            </button>
          )}
        </div>
        <button onClick={newLink} className="mt-2 w-full py-1 text-xs text-stone-500 underline">
          Make a new link (stops the old one)
        </button>
      </section>

      {/* Members */}
      <h2 className="mt-8 mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-stone-500">
        In this group ({members.length})
      </h2>
      <ul className="divide-y divide-stone-100 rounded-2xl bg-white ring-1 ring-stone-200">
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
              <p className="truncate text-xs text-stone-500">
                {m.id === me?.id ? "you" : m.user_id ? (m.email ?? "joined") : `not joined yet${m.email ? ` · ${m.email}` : ""}`}
              </p>
            </div>
            {m.id !== me?.id && !used(m.id) && (
              <button onClick={() => remove(m.id, m.name)} className="px-2 text-stone-400" aria-label={`Remove ${m.name}`}>
                ✕
              </button>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-2 px-1 text-xs text-stone-500">Tap an avatar to change it, or a name to edit it.</p>

      <h2 className="mt-8 mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-stone-500">Add someone by name</h2>
      <form onSubmit={add} className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-stone-200">
        <input required placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-lg bg-stone-100 px-3 py-2 outline-none" />
        <input type="email" placeholder="Their email (optional)" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-lg bg-stone-100 px-3 py-2 outline-none" />
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <button disabled={busy} className="w-full rounded-xl bg-stone-900 py-2.5 font-semibold text-white disabled:opacity-50">Add to group</button>
        <p className="text-xs text-stone-500">
          Handy for logging expenses before they join. When they open the invite link with this email, they take over this spot.
        </p>
      </form>

      {/* Group settings */}
      <h2 className="mt-8 mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-stone-500">Group</h2>
      <div className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-stone-200">
        <input
          key={group.name}
          defaultValue={group.name}
          maxLength={60}
          onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== group.name && updateGroup({ name: e.target.value.trim() })}
          className="w-full rounded-lg bg-stone-100 px-3 py-2 font-medium outline-none"
          aria-label="Group name"
        />
        <div className="flex flex-wrap gap-1.5">
          {GROUP_EMOJIS.map((em) => (
            <button
              key={em}
              onClick={() => updateGroup({ emoji: em })}
              className={`h-9 w-9 rounded-lg text-lg ${group.emoji === em ? "bg-orange-100 ring-2 ring-brand" : "bg-stone-100"}`}
            >
              {em}
            </button>
          ))}
        </div>
        <label className="flex items-center justify-between">
          <span className="text-stone-600">Currency</span>
          <select
            value={group.currency}
            disabled={expenses.length > 0}
            onChange={(e) => updateGroup({ currency: e.target.value })}
            className="rounded-lg bg-stone-100 px-2 py-1.5 disabled:opacity-60"
          >
            {[...new Set([group.currency, ...CURRENCIES])].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        {expenses.length > 0 && <p className="text-xs text-stone-500">Currency is locked once there are expenses.</p>}
      </div>

      <button onClick={leave} className="mt-8 w-full rounded-xl py-3 font-medium text-owe ring-1 ring-red-200">
        Leave group
      </button>
    </main>
  );
}
