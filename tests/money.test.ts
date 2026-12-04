import { test } from "node:test";
import assert from "node:assert/strict";
import { netBalances, simplifyDebts, splitEqual, splitPercent, toCents, guessCategory } from "../src/lib/money.ts";

test("toCents parses euro formats", () => {
  assert.equal(toCents("12"), 1200);
  assert.equal(toCents("12,5"), 1250);
  assert.equal(toCents("12.50"), 1250);
  assert.equal(toCents("1.234,56"), 123456);
  assert.equal(toCents("€ 7,05"), 705);
  assert.equal(toCents("abc"), null);
  assert.equal(toCents("1.234"), null);
});

test("splitEqual distributes leftover cents", () => {
  assert.deepEqual(splitEqual(1000, ["a", "b", "c"]), { a: 334, b: 333, c: 333 });
});

test("splitPercent sums exactly", () => {
  const s = splitPercent(1000, { a: 33.33, b: 33.33, c: 33.34 });
  assert.equal(s.a + s.b + s.c, 1000);
  assert.deepEqual(splitPercent(10000, { a: 50, b: 30, c: 20 }), { a: 5000, b: 3000, c: 2000 });
});

test("balances and simplified debts", () => {
  const ex = [
    { id: "1", paid_by: "a", amount_cents: 9000 },
    { id: "2", paid_by: "b", amount_cents: 3000 },
  ] as never[];
  const sp = [
    { expense_id: "1", member_id: "a", share_cents: 3000 },
    { expense_id: "1", member_id: "b", share_cents: 3000 },
    { expense_id: "1", member_id: "c", share_cents: 3000 },
    { expense_id: "2", member_id: "b", share_cents: 1500 },
    { expense_id: "2", member_id: "c", share_cents: 1500 },
  ] as never[];
  const net = netBalances(["a", "b", "c"], ex, sp, []);
  assert.deepEqual(net, { a: 6000, b: -1500, c: -4500 });
  assert.deepEqual(simplifyDebts(net), [
    { from: "c", to: "a", amount: 4500 },
    { from: "b", to: "a", amount: 1500 },
  ]);
  const after = netBalances(["a", "b", "c"], ex, sp, [{ id: "s", from_member: "c", to_member: "a", amount_cents: 4500 }] as never[]);
  assert.deepEqual(simplifyDebts(after), [{ from: "b", to: "a", amount: 1500 }]);
});

test("guessCategory", () => {
  assert.equal(guessCategory("Taxi to airport"), "transport");
  assert.equal(guessCategory("Tapas at El Xampanyet"), "food");
  assert.equal(guessCategory("Sagrada Familia tickets"), "sights");
});

test("toCents ignores any currency symbol", () => {
  assert.equal(toCents("£20"), 2000);
  assert.equal(toCents("$ 4.99"), 499);
});
