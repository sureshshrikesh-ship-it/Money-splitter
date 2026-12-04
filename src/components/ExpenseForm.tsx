"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useGroup } from "./GroupProvider";
import { Avatar } from "./Avatar";
import { CATEGORIES, CURRENCIES, currencySymbol, fmt, guessCategory, splitEqual, splitPercent, toCents } from "@/lib/money";
import { convertCents, fetchRate, parseRate, rateToInput, type FxQuote } from "@/lib/fx";
import type { Expense, ExpenseSplit, SplitType } from "@/lib/types";

const QUICK = [
  { label: "Lunch", cat: "food" },
  { label: "Dinner", cat: "food" },
  { label: "Drinks", cat: "drinks" },
  { label: "Coffee", cat: "food" },
  { label: "Taxi", cat: "transport" },
  { label: "Fuel", cat: "transport" },
  { label: "Groceries", cat: "groceries" },
  { label: "Tickets", cat: "sights" },
];

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function centsToInput(c: number) {
  return (c / 100).toFixed(2).replace(/\.00$/, "");
}

const payKey = (groupId: string) => `splitter:pay-currency:${groupId}`;
function rememberedPayCurrency(groupId: string | undefined): string | null {
  if (!groupId) return null;
  try {
    return window.localStorage.getItem(payKey(groupId));
  } catch {
    return null;
  }
}
function rememberPayCurrency(groupId: string, cur: string) {
  try {
    window.localStorage.setItem(payKey(groupId), cur);
  } catch {
    /* ignore */
  }
}

function shortDate(iso: string) {
  const d = new Date(`${iso}T12:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function ExpenseForm({ expense, existingSplits }: { expense?: Expense; existingSplits?: ExpenseSplit[] }) {
  const router = useRouter();
  const { me, members, reload, base, group, money } = useGroup();
  const currency = group?.currency ?? "EUR";
  const sym = currencySymbol(currency);
  const ids = useMemo(() => members.map((m) => m.id), [members]);
  const amountRef = useRef<HTMLInputElement>(null);

  const savedFx = expense?.orig_currency && expense.orig_amount_cents && expense.fx_rate ? expense : null;
  const [amount, setAmount] = useState(
    savedFx ? centsToInput(savedFx.orig_amount_cents!) : expense ? centsToInput(expense.amount_cents) : "",
  );
  // The currency the money was actually paid in; converted into the group currency on save.
  const [payCurrency, setPayCurrency] = useState<string>(() => savedFx?.orig_currency ?? currency);
  const [rateInput, setRateInput] = useState(savedFx ? rateToInput(Number(savedFx.fx_rate)) : "");
  const [quote, setQuote] = useState<FxQuote | null>(
    savedFx ? { rate: Number(savedFx.fx_rate), date: savedFx.fx_date ?? "", source: (savedFx.fx_source as FxQuote["source"]) ?? "ECB via Frankfurter" } : null,
  );
  const [rateEdited, setRateEdited] = useState(false);
  const [rateState, setRateState] = useState<"idle" | "loading" | "error">("idle");
  const [rateNonce, setRateNonce] = useState(0);
  const skipFirstFetch = useRef(!!savedFx);
  const foreign = payCurrency !== currency;
  const [description, setDescription] = useState(expense?.description ?? "");
  const [category, setCategory] = useState(expense?.category ?? "other");
  const [categoryTouched, setCategoryTouched] = useState(!!expense);
  const [paidBy, setPaidBy] = useState(expense?.paid_by ?? me?.id ?? ids[0]);
  const [splitType, setSplitType] = useState<SplitType>(expense?.split_type ?? "equal");
  const [spentOn, setSpentOn] = useState(expense?.spent_on ?? todayISO());
  const [included, setIncluded] = useState<string[]>(
    expense && expense.split_type === "equal" && existingSplits ? existingSplits.filter((s) => s.share_cents > 0).map((s) => s.member_id) : ids,
  );
  const evenPct = useMemo(() => {
    const base = Math.floor(10000 / ids.length) / 100;
    return Object.fromEntries(ids.map((id, i) => [id, i === ids.length - 1 ? +(100 - base * (ids.length - 1)).toFixed(2) : base]));
  }, [ids]);
  const [percents, setPercents] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      ids.map((id) => {
        const s = existingSplits?.find((x) => x.member_id === id);
        return [id, expense?.split_type === "percent" && s?.percent != null ? String(+s.percent) : String(evenPct[id])];
      }),
    ),
  );
  const [exacts, setExacts] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      ids.map((id) => {
        const s = existingSplits?.find((x) => x.member_id === id);
        return [id, expense?.split_type === "exact" && s ? centsToInput(s.share_cents) : ""];
      }),
    ),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // New expenses start in the currency this person last paid in for this group.
  useEffect(() => {
    if (expense || !group) return;
    const last = rememberedPayCurrency(group.id);
    if (last && last !== payCurrency) setPayCurrency(last);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group?.id]);

  // Fetch a live rate whenever the paid-in currency changes (or on refresh).
  useEffect(() => {
    if (!foreign) {
      setRateState("idle");
      return;
    }
    if (skipFirstFetch.current) {
      skipFirstFetch.current = false;
      return;
    }
    const ctrl = new AbortController();
    setRateState("loading");
    fetchRate(payCurrency, currency, ctrl.signal)
      .then((q) => {
        setQuote(q);
        setRateInput(rateToInput(q.rate));
        setRateEdited(false);
        setRateState("idle");
      })
      .catch((e) => {
        if ((e as Error).name === "AbortError") return;
        setRateState("error");
      });
    return () => ctrl.abort();
  }, [payCurrency, currency, foreign, rateNonce]);

  const rate = foreign ? parseRate(rateInput) : 1;
  const enteredCents = toCents(amount);
  const total = enteredCents && enteredCents > 0 ? (foreign ? (rate ? convertCents(enteredCents, rate) : null) : enteredCents) : enteredCents;

  // Compute the per-person shares and whether they are valid.
  const computed = useMemo(() => {
    if (!total || total <= 0) return { shares: null as Record<string, number> | null, hint: "", ok: false };
    if (splitType === "equal") {
      if (included.length === 0) return { shares: null, hint: "Pick at least one person", ok: false };
      const order = ids.filter((id) => included.includes(id));
      const shares = splitEqual(total, order);
      return { shares, hint: `${money(Math.floor(total / order.length))} each`, ok: true };
    }
    if (splitType === "percent") {
      const p: Record<string, number> = {};
      let sum = 0;
      for (const id of ids) {
        const v = parseFloat((percents[id] || "0").replace(",", "."));
        if (!Number.isFinite(v) || v < 0) return { shares: null, hint: "Percentages must be numbers", ok: false };
        p[id] = v;
        sum += v;
      }
      const left = +(100 - sum).toFixed(3);
      if (Math.abs(left) > 0.001) return { shares: null, hint: left > 0 ? `${left}% left to assign` : `${-left}% too much`, ok: false };
      return { shares: splitPercent(total, p), hint: "Adds up to 100% ✓", ok: true };
    }
    const shares: Record<string, number> = {};
    let sum = 0;
    for (const id of ids) {
      const raw = exacts[id] ?? "";
      const c = raw.trim() === "" ? 0 : toCents(raw);
      if (c === null) return { shares: null, hint: "Check the amounts", ok: false };
      shares[id] = c;
      sum += c;
    }
    const left = total - sum;
    if (left !== 0) return { shares: null, hint: left > 0 ? `${money(left)} left to assign` : `${money(-left)} too much`, ok: false };
    return { shares, hint: "Adds up ✓", ok: true };
  }, [total, splitType, included, percents, exacts, ids, money]);

  const canSave = !!total && total > 0 && description.trim().length > 0 && computed.ok && !busy;

  function onDescription(v: string) {
    setDescription(v);
    if (!categoryTouched) {
      const g = guessCategory(v);
      setCategory(g ?? "other");
    }
  }

  async function save(addAnother = false) {
    if (!canSave || !computed.shares || !total) return;
    setBusy(true);
    setError(null);
    const splits = ids.map((id) => ({
      member_id: id,
      share_cents: computed.shares![id] ?? 0,
      percent: splitType === "percent" ? parseFloat((percents[id] || "0").replace(",", ".")) : null,
    }));
    const fx =
      foreign && rate && enteredCents
        ? {
            amount_cents: enteredCents,
            currency: payCurrency,
            rate,
            date: rateEdited || !quote ? todayISO() : quote.date,
            source: rateEdited || !quote ? "manual" : quote.source,
          }
        : null;
    const { error } = await createClient().rpc("save_group_expense", {
      p_group: group!.id,
      p_id: expense?.id ?? null,
      p_description: description.trim(),
      p_amount_cents: total,
      p_currency: currency,
      p_category: category,
      p_paid_by: paidBy,
      p_split_type: splitType,
      p_spent_on: spentOn,
      p_splits: splits,
      p_fx: fx,
    });
    if (error) {
      setError(error.message);
      setBusy(false);
      return;
    }
    rememberPayCurrency(group!.id, payCurrency);
    await reload();
    if (addAnother) {
      setAmount("");
      setDescription("");
      setCategory("other");
      setCategoryTouched(false);
      setBusy(false);
      amountRef.current?.focus();
    } else {
      router.push(base);
    }
  }

  async function remove() {
    if (!expense) return;
    if (!window.confirm(`Delete "${expense.description}"?`)) return;
    setBusy(true);
    const { error } = await createClient().from("expenses").delete().eq("id", expense.id);
    if (error) {
      setError(error.message);
      setBusy(false);
      return;
    }
    await reload();
    router.push(base);
  }

  const chip = (active: boolean) =>
    `rounded-full px-3 py-1.5 text-sm font-medium transition ${active ? "bg-stone-900 text-white" : "bg-white text-stone-700 ring-1 ring-stone-200"}`;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      className="pb-40"
    >
      <header className="flex items-center justify-between px-4 pt-4">
        <button type="button" onClick={() => router.push(base)} className="py-2 pr-4 text-stone-600">
          ✕ Cancel
        </button>
        <h1 className="font-semibold">{expense ? "Edit expense" : "Add expense"}</h1>
        <span className="w-16" />
      </header>

      {/* Amount */}
      <div className="mt-6 flex items-center justify-center gap-1 px-4">
        <span className="text-4xl font-semibold text-stone-400">{currencySymbol(payCurrency)}</span>
        <input
          ref={amountRef}
          autoFocus={!expense}
          inputMode="decimal"
          enterKeyHint="next"
          placeholder="0"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="w-48 bg-transparent text-center text-5xl font-bold outline-none placeholder:text-stone-300"
          aria-label="Amount"
        />
      </div>

      {/* Paid in currency + live conversion */}
      <div className="mt-2 flex flex-col items-center gap-2 px-4">
        <label className="flex items-center gap-2 text-sm text-stone-600">
          Paid in
          <select
            value={payCurrency}
            onChange={(e) => {
              setPayCurrency(e.target.value);
              setRateEdited(false);
            }}
            className="rounded-full bg-white px-3 py-1 font-semibold text-stone-900 ring-1 ring-stone-200 outline-none"
            aria-label="Currency paid in"
          >
            {[...new Set([currency, ...CURRENCIES])].map((c) => (
              <option key={c} value={c}>
                {currencySymbol(c) !== c ? `${currencySymbol(c)} ${c}` : c}
                {c === currency ? " (group)" : ""}
              </option>
            ))}
          </select>
        </label>
        {foreign && (
          <div className="w-full rounded-2xl bg-white px-3 py-2.5 text-sm ring-1 ring-stone-200">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-stone-500">In {currency}</span>
              <span className="text-lg font-semibold">
                {rateState === "loading" && !rate ? "…" : total && total > 0 ? money(total) : money(0)}
              </span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-1 gap-y-1 text-stone-500">
              <span>1 {payCurrency} =</span>
              <input
                inputMode="decimal"
                value={rateInput}
                onChange={(e) => {
                  setRateInput(e.target.value);
                  setRateEdited(true);
                }}
                placeholder={rateState === "loading" ? "…" : "rate"}
                className="w-20 rounded-md bg-stone-100 px-1.5 py-0.5 text-right text-stone-900 outline-none"
                aria-label={`${currency} per ${payCurrency}`}
              />
              <span>{currency}</span>
              <button
                type="button"
                onClick={() => setRateNonce((n) => n + 1)}
                className="ml-auto rounded-full px-2 py-0.5 text-brand ring-1 ring-orange-200"
                disabled={rateState === "loading"}
              >
                {rateState === "loading" ? "Getting rate…" : "↻ Live rate"}
              </button>
            </div>
            <p className="mt-1 text-xs text-stone-400">
              {rateState === "error"
                ? "Couldn't get a live rate. Check your connection or type the rate yourself."
                : rateEdited
                  ? "Using your own rate."
                  : quote
                    ? `${quote.source === "open.er-api.com" ? "open.er-api.com" : "ECB rate"}, ${shortDate(quote.date)}${enteredCents ? ` · ${fmt(enteredCents, payCurrency)} paid` : ""}`
                    : ""}
            </p>
          </div>
        )}
      </div>

      {/* Description */}
      <div className="mx-4 mt-6 flex items-center gap-2 rounded-xl bg-white px-3 ring-1 ring-stone-200 focus-within:ring-brand">
        <span className="text-xl">{CATEGORIES.find((c) => c.id === category)?.icon}</span>
        <input
          placeholder="What was it for?"
          value={description}
          onChange={(e) => onDescription(e.target.value)}
          enterKeyHint="done"
          className="w-full bg-transparent py-3 outline-none"
          aria-label="Description"
        />
      </div>
      {!expense && (
        <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto px-4 pb-1">
          {QUICK.map((q) => (
            <button
              type="button"
              key={q.label}
              onClick={() => {
                setDescription(q.label);
                setCategory(q.cat);
                setCategoryTouched(true);
              }}
              className="shrink-0 rounded-full bg-orange-50 px-3 py-1 text-sm text-orange-900 ring-1 ring-orange-200"
            >
              {q.label}
            </button>
          ))}
        </div>
      )}

      {/* Paid by */}
      <Section title="Paid by">
        <div className="flex flex-wrap gap-2">
          {members.map((m, i) => (
            <button type="button" key={m.id} onClick={() => setPaidBy(m.id)} className={`${chip(paidBy === m.id)} flex items-center gap-1.5 pl-1.5`}>
              <Avatar member={m} index={i} size="sm" />
              {m.id === me?.id ? "Me" : m.name}
            </button>
          ))}
        </div>
      </Section>

      {/* Split */}
      <Section title="Split">
        <div className="grid grid-cols-3 rounded-xl bg-stone-200/70 p-1 text-sm font-medium">
          {(
            [
              ["equal", "Equally"],
              ["percent", "By %"],
              ["exact", `Exact ${sym}`],
            ] as const
          ).map(([v, l]) => (
            <button
              type="button"
              key={v}
              onClick={() => setSplitType(v)}
              className={`rounded-lg py-2 ${splitType === v ? "bg-white shadow-sm" : "text-stone-600"}`}
            >
              {l}
            </button>
          ))}
        </div>

        <div className="mt-3 divide-y divide-stone-100 rounded-2xl bg-white ring-1 ring-stone-200">
          {members.map((m, i) => {
            const share = computed.shares?.[m.id];
            return (
              <div key={m.id} className="flex items-center gap-3 px-3 py-2.5">
                <Avatar member={m} index={i} size="sm" />
                <span className="flex-1 font-medium">{m.id === me?.id ? "Me" : m.name}</span>
                {splitType === "equal" && (
                  <>
                    <span className="text-sm text-stone-500">{included.includes(m.id) && share != null ? money(share) : ""}</span>
                    <input
                      type="checkbox"
                      className="h-6 w-6 accent-[#d9480f]"
                      checked={included.includes(m.id)}
                      onChange={(e) =>
                        setIncluded(e.target.checked ? [...included, m.id] : included.filter((x) => x !== m.id))
                      }
                      aria-label={`Include ${m.name}`}
                    />
                  </>
                )}
                {splitType === "percent" && (
                  <>
                    <span className="text-sm text-stone-500">{share != null ? money(share) : ""}</span>
                    <div className="flex items-center rounded-lg bg-stone-100 px-2">
                      <input
                        inputMode="decimal"
                        value={percents[m.id] ?? ""}
                        onChange={(e) => setPercents({ ...percents, [m.id]: e.target.value })}
                        className="w-14 bg-transparent py-1.5 text-right outline-none"
                        aria-label={`${m.name} percent`}
                      />
                      <span className="text-stone-500">%</span>
                    </div>
                  </>
                )}
                {splitType === "exact" && (
                  <div className="flex items-center rounded-lg bg-stone-100 px-2">
                    <span className="text-stone-500">{sym}</span>
                    <input
                      inputMode="decimal"
                      placeholder="0"
                      value={exacts[m.id] ?? ""}
                      onChange={(e) => setExacts({ ...exacts, [m.id]: e.target.value })}
                      className="w-20 bg-transparent py-1.5 text-right outline-none"
                      aria-label={`${m.name} amount`}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {total ? (
          <p className={`mt-2 px-1 text-sm ${computed.ok ? "text-stone-500" : "text-owe"}`}>{computed.hint}</p>
        ) : null}
      </Section>

      {/* Details */}
      <Section title="Details">
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((c) => (
            <button
              type="button"
              key={c.id}
              onClick={() => {
                setCategory(c.id);
                setCategoryTouched(true);
              }}
              className={chip(category === c.id)}
            >
              {c.icon} {c.label}
            </button>
          ))}
        </div>
        <label className="mt-3 flex items-center justify-between rounded-xl bg-white px-3 py-2 ring-1 ring-stone-200">
          <span className="text-stone-600">Date</span>
          <input type="date" value={spentOn} onChange={(e) => setSpentOn(e.target.value)} className="bg-transparent outline-none" />
        </label>
        {expense && (
          <button type="button" onClick={remove} className="mt-6 w-full rounded-xl py-3 font-medium text-owe ring-1 ring-red-200">
            Delete expense
          </button>
        )}
      </Section>

      <div className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-md border-t border-stone-200 bg-[#faf7f2]/95 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur">
        {error && <p className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <div className="flex gap-2">
          {!expense && (
            <button
              type="button"
              disabled={!canSave}
              onClick={() => save(true)}
              className="rounded-2xl px-4 py-4 font-semibold text-stone-700 ring-1 ring-stone-300 disabled:opacity-40"
            >
              Save + new
            </button>
          )}
          <button
            type="submit"
            disabled={!canSave}
            className="flex-1 rounded-2xl bg-brand py-4 text-lg font-semibold text-white active:bg-brand-dark disabled:opacity-40"
          >
            {busy ? "Saving…" : total ? `Save ${money(total)}` : "Save"}
          </button>
        </div>
      </div>
    </form>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mx-4 mt-6">
      <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-stone-500">{title}</h2>
      {children}
    </section>
  );
}
