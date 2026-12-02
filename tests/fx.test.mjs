import { test } from "node:test";
import assert from "node:assert/strict";
import { loadRates, FX_CACHE_KEY } from "../site/js/fx.js";

const mem = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), m };
};
const ok = (body) => ({ ok: true, status: 200, json: async () => body });
const fail = () => ({ ok: false, status: 503, json: async () => ({}) });
const er = { result: "success", time_last_update_unix: 1764633600, rates: { PLN: 1, RWF: 362, USD: 0.24, EUR: 0.22, GBP: 0.19, JPY: 37 } };
const snapshot = { base: "PLN", rates: { RWF: 350, USD: 0.25, EUR: 0.23, GBP: 0.2 }, source: "open.er-api.com", asOf: "2026-12-01T00:00:00Z", fetchedAt: "2026-12-01T00:00:00Z" };

test("live from er-api, only the five currencies kept, cached", async () => {
  const s = mem();
  const r = await loadRates({ fetchImpl: async () => ok(er), storage: s });
  assert.equal(r.status, "live");
  assert.deepEqual(Object.keys(r.rates).sort(), ["EUR", "GBP", "RWF", "USD"]);
  assert.ok(s.m.has(FX_CACHE_KEY));
  const again = await loadRates({ fetchImpl: async () => { throw new Error("no network"); }, storage: s });
  assert.equal(again.status, "cached");
});
test("falls back to Frankfurter and borrows RWF", async () => {
  const fetchImpl = async (url) => (url.includes("er-api") ? fail() : ok({ date: "2026-12-02", rates: { USD: 0.245, EUR: 0.225, GBP: 0.188 } }));
  const r = await loadRates({ fetchImpl, storage: mem(), snapshot });
  assert.equal(r.status, "live-partial");
  assert.equal(r.rates.RWF, 350);
  assert.equal(r.rates.USD, 0.245);
});
test("offline uses the bundled snapshot", async () => {
  const r = await loadRates({ fetchImpl: async () => { throw new Error("offline"); }, storage: mem(), snapshot });
  assert.equal(r.status, "snapshot");
});
test("nothing at all says unavailable", async () => {
  const r = await loadRates({ fetchImpl: async () => fail(), storage: mem() });
  assert.equal(r.status, "unavailable");
});
