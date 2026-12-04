/** Live exchange rates from free, key-less sources. */

export type FxQuote = {
  /** Units of `to` for 1 unit of `from`. */
  rate: number;
  /** Day the rate was published (YYYY-MM-DD). */
  date: string;
  source: "ECB via Frankfurter" | "open.er-api.com";
};

const cache = new Map<string, { at: number; quote: FxQuote }>();
const TTL_MS = 10 * 60 * 1000;

async function getJson(url: string, signal?: AbortSignal) {
  const res = await fetch(url, { signal, cache: "no-store" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/** Latest rate for 1 `from` in `to`. Tries the ECB rates first, then a wider-coverage fallback. */
export async function fetchRate(from: string, to: string, signal?: AbortSignal): Promise<FxQuote> {
  if (from === to) return { rate: 1, date: new Date().toISOString().slice(0, 10), source: "ECB via Frankfurter" };
  const key = `${from}>${to}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.quote;

  let quote: FxQuote | null = null;
  try {
    const j = await getJson(`https://api.frankfurter.dev/v1/latest?base=${from}&symbols=${to}`, signal);
    const r = j?.rates?.[to];
    if (typeof r === "number" && r > 0) quote = { rate: r, date: String(j.date), source: "ECB via Frankfurter" };
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
  }
  if (!quote) {
    const j = await getJson(`https://open.er-api.com/v6/latest/${from}`, signal);
    const r = j?.rates?.[to];
    if (j?.result !== "success" || typeof r !== "number" || r <= 0) throw new Error(`No rate for ${from} → ${to}`);
    const d = j.time_last_update_unix ? new Date(j.time_last_update_unix * 1000) : new Date();
    quote = { rate: r, date: d.toISOString().slice(0, 10), source: "open.er-api.com" };
  }
  cache.set(key, { at: Date.now(), quote });
  return quote;
}

/** Convert minor units with a rate, rounding to the nearest cent. */
export function convertCents(cents: number, rate: number): number {
  return Math.round(cents * rate);
}

/** Parse a user-typed rate ("1,17" or "1.17"). */
export function parseRate(input: string): number | null {
  const s = input.trim().replace(",", ".");
  if (!/^\d*\.?\d+$/.test(s)) return null;
  const n = parseFloat(s);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Trim a rate for display/editing: 1.17234567 → "1.172346". */
export function rateToInput(rate: number): string {
  return String(+rate.toPrecision(7));
}
