import type { Expense, ExpenseSplit, Settlement } from "./types";

/** Parse "12", "12.5", "12,50", "€ 1.234,56" into cents. Returns null if invalid. */
export function toCents(input: string): number | null {
  let s = input.replace(/[\p{Sc}\s]/gu, "");
  if (!s) return null;
  // If both separators exist, the last one is the decimal separator.
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma > -1 && lastDot > -1) {
    if (lastComma > lastDot) s = s.replace(/\./g, "").replace(",", ".");
    else s = s.replace(/,/g, "");
  } else if (lastComma > -1) {
    s = s.replace(",", ".");
  }
  if (!/^\d*\.?\d{0,2}$/.test(s) || s === ".") return null;
  const n = Math.round(parseFloat(s) * 100);
  return Number.isFinite(n) ? n : null;
}

export function fmt(cents: number, currency = "EUR"): string {
  return new Intl.NumberFormat("en-IE", { style: "currency", currency }).format(cents / 100);
}

/** Split total equally; leftover cents go to the first people in the list. */
export function splitEqual(total: number, ids: string[]): Record<string, number> {
  const out: Record<string, number> = {};
  if (ids.length === 0) return out;
  const base = Math.floor(total / ids.length);
  let rem = total - base * ids.length;
  for (const id of ids) {
    out[id] = base + (rem > 0 ? 1 : 0);
    if (rem > 0) rem--;
  }
  return out;
}

/** Split by percentages (must sum to 100). Uses largest-remainder rounding so cents add up exactly. */
export function splitPercent(total: number, pct: Record<string, number>): Record<string, number> {
  const ids = Object.keys(pct).filter((id) => pct[id] > 0);
  const raw = ids.map((id) => ({ id, exact: (total * pct[id]) / 100 }));
  const out: Record<string, number> = {};
  let assigned = 0;
  for (const r of raw) {
    out[r.id] = Math.floor(r.exact);
    assigned += out[r.id];
  }
  let rem = total - assigned;
  const byFrac = [...raw].sort((a, b) => (b.exact % 1) - (a.exact % 1));
  for (let i = 0; rem > 0 && byFrac.length > 0; i = (i + 1) % byFrac.length, rem--) out[byFrac[i].id] += 1;
  return out;
}

/** Net balance per member: positive = is owed money, negative = owes money. */
export function netBalances(
  memberIds: string[],
  expenses: Expense[],
  splits: ExpenseSplit[],
  settlements: Settlement[],
): Record<string, number> {
  const net: Record<string, number> = Object.fromEntries(memberIds.map((id) => [id, 0]));
  for (const e of expenses) net[e.paid_by] = (net[e.paid_by] ?? 0) + e.amount_cents;
  for (const s of splits) net[s.member_id] = (net[s.member_id] ?? 0) - s.share_cents;
  for (const s of settlements) {
    net[s.from_member] = (net[s.from_member] ?? 0) + s.amount_cents;
    net[s.to_member] = (net[s.to_member] ?? 0) - s.amount_cents;
  }
  return net;
}

export type Transfer = { from: string; to: string; amount: number };

/** Minimal-ish set of payments to settle everyone up (greedy, like Splitwise's "simplify debts"). */
export function simplifyDebts(net: Record<string, number>): Transfer[] {
  const debtors = Object.entries(net).filter(([, v]) => v < 0).map(([id, v]) => ({ id, v: -v }));
  const creditors = Object.entries(net).filter(([, v]) => v > 0).map(([id, v]) => ({ id, v }));
  const out: Transfer[] = [];
  while (debtors.length && creditors.length) {
    debtors.sort((a, b) => b.v - a.v);
    creditors.sort((a, b) => b.v - a.v);
    const d = debtors[0];
    const c = creditors[0];
    const amt = Math.min(d.v, c.v);
    if (amt > 0) out.push({ from: d.id, to: c.id, amount: amt });
    d.v -= amt;
    c.v -= amt;
    if (d.v === 0) debtors.shift();
    if (c.v === 0) creditors.shift();
  }
  return out;
}

export const CATEGORIES: { id: string; label: string; icon: string; words: string[] }[] = [
  { id: "food", label: "Food", icon: "🍽️", words: ["tapas", "dinner", "lunch", "breakfast", "brunch", "restaurant", "paella", "food", "pizza", "burger", "cafe", "café", "coffee", "churros", "snack", "bakery", "menu"] },
  { id: "drinks", label: "Drinks", icon: "🍷", words: ["bar", "beer", "cerveza", "wine", "vino", "sangria", "cava", "cocktail", "drinks", "club", "vermut", "vermouth"] },
  { id: "groceries", label: "Groceries", icon: "🛒", words: ["supermarket", "mercadona", "carrefour", "lidl", "condis", "bonpreu", "groceries", "boqueria", "market", "water"] },
  { id: "transport", label: "Transport", icon: "🚕", words: ["taxi", "uber", "cabify", "bolt", "metro", "bus", "train", "renfe", "t-casual", "tcasual", "aerobus", "flight", "airport", "tram", "bike", "scooter", "fuel", "parking"] },
  { id: "stay", label: "Stay", icon: "🏨", words: ["hotel", "airbnb", "hostel", "apartment", "booking", "stay", "tourist tax"] },
  { id: "sights", label: "Sights", icon: "🎟️", words: ["sagrada", "familia", "park güell", "park guell", "guell", "casa batllo", "batlló", "pedrera", "museum", "museu", "picasso", "camp nou", "tour", "ticket", "tickets", "montjuic", "montjuïc", "cable car", "flamenco"] },
  { id: "shopping", label: "Shopping", icon: "🛍️", words: ["shop", "shopping", "souvenir", "gift", "clothes", "zara"] },
  { id: "other", label: "Other", icon: "💶", words: [] },
];

export function guessCategory(description: string): string | null {
  const d = description.toLowerCase();
  for (const c of CATEGORIES) if (c.words.some((w) => d.includes(w))) return c.id;
  return null;
}

export function categoryIcon(id: string): string {
  return CATEGORIES.find((c) => c.id === id)?.icon ?? "💶";
}

/** "€", "£", "$", "₹"… for a currency code. */
export function currencySymbol(currency: string): string {
  try {
    return new Intl.NumberFormat("en-IE", { style: "currency", currency }).formatToParts(0).find((p) => p.type === "currency")?.value ?? currency;
  } catch {
    return currency;
  }
}

export const CURRENCIES = ["EUR", "GBP", "USD", "INR", "CHF", "AUD", "CAD", "JPY", "AED", "SGD", "THB"];
