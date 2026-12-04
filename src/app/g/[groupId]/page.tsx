"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { signOut } from "@/components/GroupGate";
import { useGroup } from "@/components/GroupProvider";
import { Avatar, firstName } from "@/components/Avatar";
import { categoryIcon, fmt, netBalances, simplifyDebts } from "@/lib/money";

export default function Dashboard() {
  const { me, members, expenses, splits, settlements, memberById, group, base, money } = useGroup();
  const [tab, setTab] = useState<"activity" | "balances">("activity");
  const [menu, setMenu] = useState(false);

  const net = useMemo(
    () => netBalances(members.map((m) => m.id), expenses, splits, settlements),
    [members, expenses, splits, settlements],
  );
  const transfers = useMemo(() => simplifyDebts(net), [net]);
  const myNet = me ? net[me.id] ?? 0 : 0;
  const total = expenses.reduce((a, e) => a + e.amount_cents, 0);
  const myShare = me ? splits.filter((s) => s.member_id === me.id).reduce((a, s) => a + s.share_cents, 0) : 0;
  const memberIndex = (id: string) => members.findIndex((m) => m.id === id);

  // Merge expenses and settlements into one activity feed, grouped by day.
  const feed = useMemo(() => {
    type Item =
      | { kind: "expense"; date: string; sort: string; id: string }
      | { kind: "settlement"; date: string; sort: string; id: string };
    const items: Item[] = [
      ...expenses.map((e) => ({ kind: "expense" as const, date: e.spent_on, sort: e.spent_on + e.created_at, id: e.id })),
      ...settlements.map((s) => ({ kind: "settlement" as const, date: s.created_at.slice(0, 10), sort: s.created_at.slice(0, 10) + s.created_at, id: s.id })),
    ].sort((a, b) => (a.sort < b.sort ? 1 : -1));
    const groups: { date: string; items: Item[] }[] = [];
    for (const it of items) {
      const g = groups[groups.length - 1];
      if (g && g.date === it.date) g.items.push(it);
      else groups.push({ date: it.date, items: [it] });
    }
    return groups;
  }, [expenses, settlements]);

  return (
    <main className="pb-32">
      <header className="sticky top-0 z-10 flex items-center justify-between bg-[#faf7f2]/90 px-4 pb-2 pt-4 backdrop-blur">
        <Link href="/" className="min-w-0" aria-label="All groups">
          <p className="text-xs font-medium uppercase tracking-wide text-brand">‹ Groups</p>
          <h1 className="truncate text-xl font-bold">
            {group?.name} {group?.emoji}
          </h1>
        </Link>
        <div className="relative">
          <button onClick={() => setMenu(!menu)} aria-label="Menu">
            <Avatar member={me ?? undefined} index={me ? memberIndex(me.id) : 0} />
          </button>
          {menu && (
            <div className="absolute right-0 mt-2 w-48 overflow-hidden rounded-xl border border-stone-200 bg-white shadow-lg">
              <Link href={`${base}/members`} className="block px-4 py-3 hover:bg-stone-50">👥 Members &amp; invite</Link>
              <Link href="/" className="block px-4 py-3 hover:bg-stone-50">🗂️ All groups</Link>
              <button onClick={signOut} className="block w-full px-4 py-3 text-left hover:bg-stone-50">↩️ Sign out</button>
            </div>
          )}
        </div>
      </header>

      <section className="mx-4 mt-2 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-stone-200">
        <p className="text-sm text-stone-500">Overall, you</p>
        {myNet === 0 ? (
          <p className="text-2xl font-bold">are all settled up ✨</p>
        ) : myNet > 0 ? (
          <p className="text-2xl font-bold text-owed">are owed {money(myNet)}</p>
        ) : (
          <p className="text-2xl font-bold text-owe">owe {money(-myNet)}</p>
        )}
        <div className="mt-3 flex gap-4 text-sm text-stone-500">
          <span>Total <b className="text-stone-800">{money(total)}</b></span>
          <span>Your share <b className="text-stone-800">{money(myShare)}</b></span>
        </div>
        {transfers.length > 0 && (
          <Link href={`${base}/settle`} className="mt-4 block rounded-xl bg-stone-900 py-2.5 text-center text-sm font-semibold text-white">
            Settle up
          </Link>
        )}
      </section>

      {members.length < 2 && (
        <Link
          href={`${base}/members`}
          className="mx-4 mt-3 flex items-center gap-3 rounded-2xl bg-orange-50 p-4 ring-1 ring-orange-200"
        >
          <span className="text-2xl">👋</span>
          <span className="flex-1 text-sm">
            <b className="block">Invite your friends</b>
            Share the group link so they can join and add expenses.
          </span>
          <span className="text-brand">›</span>
        </Link>
      )}

      <div className="mx-4 mt-4 grid grid-cols-2 rounded-xl bg-stone-200/70 p-1 text-sm font-medium">
        {(["activity", "balances"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`rounded-lg py-2 capitalize ${tab === t ? "bg-white shadow-sm" : "text-stone-600"}`}
          >
            {t === "activity" ? "Expenses" : "Balances"}
          </button>
        ))}
      </div>

      {tab === "balances" ? (
        <section className="mx-4 mt-4 space-y-4">
          <div className="rounded-2xl bg-white p-2 ring-1 ring-stone-200">
            {members.map((m, i) => {
              const v = net[m.id] ?? 0;
              return (
                <div key={m.id} className="flex items-center gap-3 px-2 py-2.5">
                  <Avatar member={m} index={i} />
                  <span className="flex-1 font-medium">{m.id === me?.id ? `${m.name} (you)` : m.name}</span>
                  <span className={`text-sm font-semibold ${v > 0 ? "text-owed" : v < 0 ? "text-owe" : "text-stone-400"}`}>
                    {v === 0 ? "settled" : v > 0 ? `gets back ${money(v)}` : `owes ${money(-v)}`}
                  </span>
                </div>
              );
            })}
          </div>
          <div>
            <h2 className="mb-2 px-1 text-sm font-semibold text-stone-500">Who owes whom</h2>
            {transfers.length === 0 ? (
              <p className="rounded-2xl bg-white p-4 text-center text-stone-500 ring-1 ring-stone-200">Nobody owes anything 🎉</p>
            ) : (
              <div className="rounded-2xl bg-white p-2 ring-1 ring-stone-200">
                {transfers.map((t) => (
                  <div key={t.from + t.to} className="flex items-center gap-2 px-2 py-2.5">
                    <Avatar member={memberById(t.from)} index={memberIndex(t.from)} size="sm" />
                    <span className="flex-1 text-sm">
                      <b>{firstName(memberById(t.from), me?.id)}</b> {t.from === me?.id ? "owe" : "owes"}{" "}
                      <b>{firstName(memberById(t.to), me?.id)}</b>
                    </span>
                    <span className="font-semibold">{money(t.amount)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      ) : feed.length === 0 ? (
        <div className="mx-4 mt-10 text-center text-stone-500">
          <div className="text-5xl">🧾</div>
          <p className="mt-3">No expenses yet.</p>
          <Link href={`${base}/add`} className="mt-1 inline-block font-semibold text-brand underline">Log the first one</Link>
        </div>
      ) : (
        <section className="mt-4 space-y-4">
          {feed.map((g) => (
            <div key={g.date}>
              <h2 className="px-5 pb-1 text-xs font-semibold uppercase tracking-wide text-stone-500">{dayLabel(g.date)}</h2>
              <ul className="mx-4 divide-y divide-stone-100 rounded-2xl bg-white ring-1 ring-stone-200">
                {g.items.map((it) => {
                  if (it.kind === "settlement") {
                    const s = settlements.find((x) => x.id === it.id)!;
                    return (
                      <li key={it.id} className="flex items-center gap-3 px-4 py-3">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-xl">🤝</span>
                        <span className="flex-1 text-sm">
                          <b>{firstName(memberById(s.from_member), me?.id)}</b> paid{" "}
                          <b>{firstName(memberById(s.to_member), me?.id)}</b>
                        </span>
                        <span className="font-semibold text-owed">{money(s.amount_cents)}</span>
                      </li>
                    );
                  }
                  const e = expenses.find((x) => x.id === it.id)!;
                  const myPart = splits.find((s) => s.expense_id === e.id && s.member_id === me?.id)?.share_cents ?? 0;
                  const iPaid = e.paid_by === me?.id;
                  const lent = iPaid ? e.amount_cents - myPart : 0;
                  return (
                    <li key={it.id}>
                      <Link href={`${base}/expense/${e.id}`} className="flex items-center gap-3 px-4 py-3 active:bg-stone-50">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-xl">{categoryIcon(e.category)}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{e.description}</span>
                          <span className="block text-xs text-stone-500">
                            {firstName(memberById(e.paid_by), me?.id)} paid{" "}
                            {e.orig_currency && e.orig_amount_cents ? (
                              <>
                                {fmt(e.orig_amount_cents, e.orig_currency)} <span className="text-stone-400">≈ {money(e.amount_cents)}</span>
                              </>
                            ) : (
                              money(e.amount_cents)
                            )}
                            {e.split_type !== "equal" && <span className="ml-1 rounded bg-stone-100 px-1">{e.split_type === "percent" ? "%" : "exact"}</span>}
                          </span>
                        </span>
                        <span className="text-right text-xs">
                          {iPaid ? (
                            lent > 0 ? (
                              <><span className="block text-stone-500">you lent</span><b className="text-owed">{money(lent)}</b></>
                            ) : (
                              <span className="text-stone-400">just you</span>
                            )
                          ) : myPart > 0 ? (
                            <><span className="block text-stone-500">you borrowed</span><b className="text-owe">{money(myPart)}</b></>
                          ) : (
                            <span className="text-stone-400">not involved</span>
                          )}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </section>
      )}

      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 mx-auto max-w-md px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <Link
          href={`${base}/add`}
          className="pointer-events-auto flex items-center justify-center gap-2 rounded-2xl bg-brand py-4 text-lg font-semibold text-white shadow-lg shadow-orange-900/20 active:bg-brand-dark"
        >
          <span className="text-2xl leading-none">+</span> Add expense
        </Link>
      </div>
    </main>
  );
}

function dayLabel(date: string) {
  const today = new Date();
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const y = new Date(today);
  y.setDate(today.getDate() - 1);
  if (date === iso(today)) return "Today";
  if (date === iso(y)) return "Yesterday";
  return new Date(date + "T12:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}
