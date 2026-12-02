import { test } from "node:test";
import assert from "node:assert/strict";
import { convert, format, sumIn, CURRENCIES } from "../site/js/money.js";

const rates = { RWF: 360, USD: 0.25, EUR: 0.23, GBP: 0.19 };

test("supports the five currencies", () => {
  assert.deepEqual(CURRENCIES, ["PLN", "RWF", "USD", "EUR", "GBP"]);
});
test("converts through PLN", () => {
  assert.equal(convert(100, "PLN", "PLN", rates), 100);
  assert.equal(convert(100, "PLN", "USD", rates), 25);
  assert.equal(convert(25, "USD", "PLN", rates), 100);
  assert.ok(Math.abs(convert(1, "USD", "RWF", rates) - 1440) < 1e-9);
});
test("missing rate returns null, not a guess", () => {
  assert.equal(convert(10, "PLN", "RWF", {}), null);
  assert.deepEqual(sumIn([{ amount: 1, currency: "RWF" }, { amount: 2, currency: "PLN" }], "PLN", {}), { total: 2, missing: 1 });
});
test("RWF has no decimals", () => {
  assert.ok(!format(1234.56, "RWF").includes("."));
  assert.ok(format(12.5, "PLN").includes("12.50"));
});
