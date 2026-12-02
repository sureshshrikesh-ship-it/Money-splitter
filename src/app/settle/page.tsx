"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { TripGate } from "@/components/TripGate";
import { useTrip } from "@/components/TripProvider";
import { Avatar, firstName } from "@/components/Avatar";
import { createClient } from "@/lib/supabase/client";
import { fmt, netBalances, simplifyDebts, toCents } from "@/lib/money";

export default function SettlePage() {
  return (
    <TripGate>
      <Settle />
    </TripGate>
  );
}

function Settle() {
  const router = useRouter();
  const { me, members, expenses, splits, settlements, memberById, reload } = useTrip();
  const transfers = useMemo(
    () => simplifyDebts(netBalances(members.map((m) => m.id), expenses, splits, settlements)),
    [members, expenses, splits, settlements],
  );
  const idx = (id: string) => members.findIndex((m) => m.id === id);

  const [from, setFrom] = useState(me?.id ?? "");
  const [to, setTo] = useState(members.find((m) => m.id !== me?.id)?.id ?? "");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function record(fromId: string, toId: string, cents: number) {
    setBusy(true);
    setError(null);
    const { error } = await createClient().from("settlements").insert({ from_member: fromId, to_member: toId, amount_cents: cents });
    if (error) {
      setError(error.message);
      setBusy(false);
      return;
    }
    await reload();
    router.push("/");
  }

  const manualCents = toCents(amount);

  return (
    <main className="px-4 pb-16 pt-4">
      <header className="flex items-center justify-between">
        <Link href="/" className="py-2 pr-4 text-stone-600">← Back</Link>
        <h1 className="font-semibold">Settle up</h1>
        <span className="w-14" />
      </header>

      <h2 className="mt-6 mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-stone-500">Suggested payments</h2>
      {transfers.length === 0 ? (
        <p className="rounded-2xl bg-white p-4 text-center text-stone-500 ring-1 ring-stone-200">Everyone is settled up 🎉</p>
      ) : (
        <ul className="space-y-2">
          {transfers.map((t) => (
            <li key={t.from + t.to} className="rounded-2xl bg-white p-4 ring-1 ring-stone-200">
              <div className="flex items-center gap-2">
                <Avatar member={memberById(t.from)} index={idx(t.from)} size="sm" />
                <span className="text-stone-400">→</span>
                <Avatar member={memberById(t.to)} index={idx(t.to)} size="sm" />
                <span className="flex-1 text-sm">
                  <b>{firstName(memberById(t.from), me?.id)}</b> {t.from === me?.id ? "pay" : "pays"} <b>{firstName(memberById(t.to), me?.id)}</b>
                </span>
                <span className="text-lg font-bold">{fmt(t.amount)}</span>
              </div>
              <button
                disabled={busy}
                onClick={() => {
                  if (window.confirm(`Record that ${memberById(t.from)?.name} paid ${memberById(t.to)?.name} ${fmt(t.amount)}?`))
                    record(t.from, t.to, t.amount);
                }}
                className="mt-3 w-full rounded-xl bg-owed py-2.5 text-sm font-semibold text-white disabled:opacity-50"
              >
                Mark as paid
              </button>
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-8 mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-stone-500">Record another payment</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (manualCents && from && to && from !== to) record(from, to, manualCents);
        }}
        className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-stone-200"
      >
        <div className="flex items-center gap-2">
          <select value={from} onChange={(e) => setFrom(e.target.value)} className="flex-1 rounded-lg bg-stone-100 px-2 py-2">
            {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
          <span className="text-sm text-stone-500">paid</span>
          <select value={to} onChange={(e) => setTo(e.target.value)} className="flex-1 rounded-lg bg-stone-100 px-2 py-2">
            {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </div>
        <div className="flex items-center rounded-lg bg-stone-100 px-3">
          <span className="text-stone-500">€</span>
          <input inputMode="decimal" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full bg-transparent px-2 py-2 outline-none" aria-label="Payment amount" />
        </div>
        {from === to && <p className="text-sm text-owe">Pick two different people.</p>}
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <button disabled={busy || !manualCents || from === to} className="w-full rounded-xl bg-stone-900 py-2.5 font-semibold text-white disabled:opacity-40">
          Record payment
        </button>
      </form>

      {settlements.length > 0 && (
        <>
          <h2 className="mt-8 mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-stone-500">Past payments</h2>
          <ul className="divide-y divide-stone-100 rounded-2xl bg-white ring-1 ring-stone-200">
            {settlements.map((s) => (
              <li key={s.id} className="flex items-center gap-2 px-4 py-3 text-sm">
                <span className="flex-1">
                  <b>{firstName(memberById(s.from_member), me?.id)}</b> paid <b>{firstName(memberById(s.to_member), me?.id)}</b>{" "}
                  <span className="text-stone-400">{new Date(s.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>
                </span>
                <span className="font-semibold">{fmt(s.amount_cents)}</span>
                <button
                  onClick={async () => {
                    if (!window.confirm("Undo this payment?")) return;
                    await createClient().from("settlements").delete().eq("id", s.id);
                    reload();
                  }}
                  className="ml-2 text-stone-400"
                  aria-label="Undo payment"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
