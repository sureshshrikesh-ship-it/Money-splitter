import { test } from "node:test";
import assert from "node:assert/strict";
import { convertCents, fetchRate, parseRate, rateToInput } from "../src/lib/fx.ts";

test("convertCents rounds to the nearest cent", () => {
  assert.equal(convertCents(2000, 1.17345), 2347);
  assert.equal(convertCents(1, 0.5), 1);
  assert.equal(convertCents(999, 1), 999);
});

test("parseRate accepts comma or dot and rejects junk", () => {
  assert.equal(parseRate("1,17"), 1.17);
  assert.equal(parseRate(" 0.8523 "), 0.8523);
  assert.equal(parseRate("0"), null);
  assert.equal(parseRate("abc"), null);
  assert.equal(parseRate(""), null);
});

test("rateToInput trims long rates", () => {
  assert.equal(rateToInput(1.1723456789), "1.172346");
});

test("fetchRate uses Frankfurter, then falls back to open.er-api", async () => {
  const real = globalThis.fetch;
  const calls: string[] = [];
  try {
    globalThis.fetch = (async (url: string) => {
      calls.push(url);
      if (url.includes("frankfurter")) return new Response(JSON.stringify({ base: "GBP", date: "2026-12-03", rates: { EUR: 1.18 } }));
      throw new Error("unexpected");
    }) as typeof fetch;
    const q = await fetchRate("GBP", "EUR");
    assert.deepEqual(q, { rate: 1.18, date: "2026-12-03", source: "ECB via Frankfurter" });

    globalThis.fetch = (async (url: string) => {
      calls.push(url);
      if (url.includes("frankfurter")) return new Response("{}", { status: 404 });
      return new Response(JSON.stringify({ result: "success", time_last_update_unix: 1764806400, rates: { AED: 4.9 } }));
    }) as typeof fetch;
    const q2 = await fetchRate("GBP", "AED");
    assert.equal(q2.rate, 4.9);
    assert.equal(q2.source, "open.er-api.com");
    assert.equal((await fetchRate("EUR", "EUR")).rate, 1);
  } finally {
    globalThis.fetch = real;
  }
});
