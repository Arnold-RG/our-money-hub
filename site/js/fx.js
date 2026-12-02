// Live exchange rates, client-side and keyless.
// Order: fresh cache -> open.er-api.com (has RWF) -> Frankfurter (ECB, no RWF) -> stale cache -> bundled snapshot.
import { CURRENCIES } from "./money.js";

export const FX_CACHE_KEY = "omh-fx-v1";
export const FX_TTL_MS = 6 * 60 * 60 * 1000;
const WANT = CURRENCIES.filter((c) => c !== "PLN");

function pick(rates) {
  const out = {};
  for (const c of WANT) if (typeof rates?.[c] === "number" && rates[c] > 0) out[c] = rates[c];
  return out;
}

async function getJson(fetchImpl, url, timeoutMs = 8000) {
  const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    const res = await fetchImpl(url, ctrl ? { signal: ctrl.signal } : undefined);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function fromErApi(fetchImpl) {
  const j = await getJson(fetchImpl, "https://open.er-api.com/v6/latest/PLN");
  if (j.result !== "success") throw new Error("er-api error");
  return { base: "PLN", rates: pick(j.rates), source: "open.er-api.com", sourceUrl: "https://www.exchangerate-api.com", asOf: new Date(j.time_last_update_unix * 1000).toISOString(), fetchedAt: new Date().toISOString() };
}

export async function fromFrankfurter(fetchImpl) {
  const j = await getJson(fetchImpl, "https://api.frankfurter.dev/v1/latest?base=PLN&symbols=USD,EUR,GBP");
  return { base: "PLN", rates: pick(j.rates), source: "Frankfurter (ECB)", sourceUrl: "https://frankfurter.dev", asOf: new Date(j.date).toISOString(), fetchedAt: new Date().toISOString() };
}

export function complete(r) {
  return r && WANT.every((c) => r.rates?.[c] > 0);
}

// storage: {getItem, setItem}; snapshot: bundled rates object or null.
export async function loadRates({ fetchImpl = globalThis.fetch, storage = globalThis.localStorage, snapshot = null, force = false, now = Date.now() } = {}) {
  let cached = null;
  try {
    cached = JSON.parse(storage?.getItem(FX_CACHE_KEY) || "null");
  } catch {
    cached = null;
  }
  if (!force && complete(cached) && now - Date.parse(cached.fetchedAt) < FX_TTL_MS) return { ...cached, status: "cached" };

  const save = (r) => {
    try {
      storage?.setItem(FX_CACHE_KEY, JSON.stringify(r));
    } catch {
      /* storage full or blocked */
    }
  };

  try {
    const r = await fromErApi(fetchImpl);
    if (complete(r)) {
      save(r);
      return { ...r, status: "live" };
    }
  } catch {
    /* try the next source */
  }
  try {
    const r = await fromFrankfurter(fetchImpl);
    // Frankfurter has no RWF: borrow it from the cache or the snapshot and say so.
    const rwfFrom = complete(cached) ? cached : complete(snapshot) ? snapshot : null;
    if (rwfFrom) {
      r.rates.RWF = rwfFrom.rates.RWF;
      r.note = `RWF from ${rwfFrom.source}, ${rwfFrom.asOf.slice(0, 10)}`;
      save(r);
      return { ...r, status: "live-partial" };
    }
  } catch {
    /* fall through */
  }
  if (complete(cached)) return { ...cached, status: "stale" };
  if (complete(snapshot)) return { ...snapshot, status: "snapshot" };
  return { base: "PLN", rates: {}, source: "none", asOf: null, fetchedAt: null, status: "unavailable" };
}
