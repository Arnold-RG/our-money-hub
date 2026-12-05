// Live exchange rates fetched by the browser, keyless.
// Order: fresh cache -> open.er-api.com (has RWF) -> Frankfurter (ECB, no RWF) -> stale cache -> bundled snapshot.
import { CURRENCIES, type Rates } from "./money";
import type { Currency } from "./types";

export const FX_CACHE_KEY = "omh-fx-v2";
export const FX_TTL_MS = 6 * 60 * 60 * 1000;
const WANT = CURRENCIES.filter((c) => c !== "PLN") as Currency[];

export interface FxResult {
  rates: Rates;
  source: string;
  asOf: string;
  fetchedAt: string;
  status: "live" | "cached" | "partial" | "stale" | "snapshot";
  note?: string;
}

type Fetch = typeof fetch;
interface KV { getItem(k: string): string | null; setItem(k: string, v: string): void }

function pick(rates: Record<string, unknown> | undefined): Rates {
  const out: Rates = {};
  for (const c of WANT) {
    const v = rates?.[c];
    if (typeof v === "number" && v > 0) out[c] = v;
  }
  return out;
}

export function complete(r: { rates?: Rates } | null | undefined): boolean {
  return !!r && WANT.every((c) => (r.rates?.[c] ?? 0) > 0);
}

/** Synchronous read of the last saved rates so totals can convert before a network fetch finishes. */
export function readCachedFx(storage?: KV | null): FxResult | null {
  if (!storage) return null;
  try {
    const cached = JSON.parse(storage.getItem(FX_CACHE_KEY) || "null") as FxResult | null;
    if (cached && complete(cached)) return { ...cached, status: cached.status === "live" ? "cached" : cached.status };
  } catch {
    /* ignore */
  }
  return null;
}

async function getJson(f: Fetch, url: string): Promise<any> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await f(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

export async function loadRates(opts: { fetchImpl?: Fetch; storage?: KV; snapshot?: FxResult | null; force?: boolean; now?: number } = {}): Promise<FxResult | null> {
  const f = opts.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const storage = opts.storage ?? globalThis.localStorage;
  const now = opts.now ?? Date.now();
  let cached: FxResult | null = null;
  try {
    cached = JSON.parse(storage.getItem(FX_CACHE_KEY) || "null");
  } catch {
    cached = null;
  }
  if (!opts.force && cached && complete(cached) && now - Date.parse(cached.fetchedAt) < FX_TTL_MS) return { ...cached, status: "cached" };
  const save = (r: FxResult) => {
    try {
      storage.setItem(FX_CACHE_KEY, JSON.stringify(r));
    } catch {
      /* storage full */
    }
  };
  try {
    const j = await getJson(f, "https://open.er-api.com/v6/latest/PLN");
    if (j.result === "success") {
      const r: FxResult = { rates: pick(j.rates), source: "open.er-api.com", asOf: new Date(j.time_last_update_unix * 1000).toISOString(), fetchedAt: new Date(now).toISOString(), status: "live" };
      if (complete(r)) {
        save(r);
        return r;
      }
    }
  } catch {
    /* next source */
  }
  try {
    const j = await getJson(f, "https://api.frankfurter.dev/v1/latest?base=PLN&symbols=USD,EUR,GBP");
    const r: FxResult = { rates: pick(j.rates), source: "Frankfurter (ECB)", asOf: new Date(j.date).toISOString(), fetchedAt: new Date(now).toISOString(), status: "partial" };
    const rwf = (cached && complete(cached) ? cached : opts.snapshot && complete(opts.snapshot) ? opts.snapshot : null);
    if (rwf) {
      r.rates.RWF = rwf.rates.RWF;
      r.note = `RWF rate from ${rwf.source}, ${rwf.asOf.slice(0, 10)}`;
      save(r);
      return r;
    }
  } catch {
    /* fall through */
  }
  if (cached && complete(cached)) return { ...cached, status: "stale" };
  if (opts.snapshot && complete(opts.snapshot)) return { ...opts.snapshot, status: "snapshot" };
  return null;
}
