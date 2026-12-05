import type { Currency } from "./types";

export const CURRENCIES: Currency[] = ["PLN", "RWF", "USD", "EUR", "GBP"];
export const CURRENCY_NAMES: Record<Currency, string> = {
  PLN: "Polish złoty",
  RWF: "Rwandan franc",
  USD: "US dollar",
  EUR: "Euro",
  GBP: "Pound sterling",
};

/** Rates are "units of X per 1 PLN". */
export type Rates = Partial<Record<Currency, number>>;

export function isCurrency(v: unknown): v is Currency {
  return typeof v === "string" && (CURRENCIES as string[]).includes(v);
}

export function decimals(cur: Currency): number {
  return cur === "RWF" ? 0 : 2;
}

export function convert(amount: number, from: Currency, to: Currency, rates: Rates): number {
  if (from === to) return amount;
  const f = from === "PLN" ? 1 : rates[from];
  const t = to === "PLN" ? 1 : rates[to];
  if (!f || !t) return amount; // unknown rate: show as-is rather than nothing
  return (amount / f) * t;
}

const cache = new Map<string, Intl.NumberFormat>();
function nf(cur: Currency, compact: boolean, whole: boolean): Intl.NumberFormat {
  const k = `${cur}|${compact}|${whole}`;
  let f = cache.get(k);
  if (!f) {
    const d = whole ? 0 : decimals(cur);
    f = new Intl.NumberFormat("en-GB", compact
      ? { style: "currency", currency: cur, notation: "compact", maximumFractionDigits: 1 }
      : { style: "currency", currency: cur, minimumFractionDigits: d, maximumFractionDigits: d });
    cache.set(k, f);
  }
  return f;
}

/** "PLN 1,234.00" style. Whole amounts drop the decimals when `smart` is on. */
export function fmt(amount: number, cur: Currency, opts: { smart?: boolean; compact?: boolean; sign?: boolean } = {}): string {
  if (!Number.isFinite(amount)) return "—";
  const whole = !!opts.smart && Math.abs(amount - Math.round(amount)) < 0.005;
  const compact = !!opts.compact && Math.abs(amount) >= 10_000_000;
  const s = nf(cur, compact, whole).format(Math.abs(amount));
  const sign = amount < 0 ? "−" : opts.sign && amount > 0 ? "+" : "";
  return sign + s;
}

export function parseAmount(v: string): number | null {
  let cleaned = v.replace(/[\s\u00a0']/g, "");
  cleaned = cleaned.includes(".") ? cleaned.replace(/,/g, "") : cleaned.replace(/,/g, ".");
  if (!/^\d*\.?\d+$|^\d+\.$/.test(cleaned)) return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n <= 0 || n > 1e12) return null;
  return Math.round(n * 100) / 100;
}

export type FmtOpts = { smart?: boolean; compact?: boolean; sign?: boolean };

/** Format an amount stored in `from` into the selected display currency. Does not mutate the original. */
export function fmtIn(amount: number, from: Currency, to: Currency, rates: Rates, opts: FmtOpts = {}): string {
  return fmt(convert(amount, from, to, rates), to, opts);
}

/** Number only, no currency symbol (for tight spaces where the currency is shown elsewhere). */
const bareCache = new Map<string, Intl.NumberFormat>();
export function fmtBare(amount: number, cur: Currency, opts: { smart?: boolean } = {}): string {
  if (!Number.isFinite(amount)) return "—";
  const compact = Math.abs(amount) >= 10_000_000;
  const whole = !!opts.smart && Math.abs(amount - Math.round(amount)) < 0.005;
  const d = whole ? 0 : decimals(cur);
  const k = `${cur}|${compact}|${d}`;
  let f = bareCache.get(k);
  if (!f) {
    f = new Intl.NumberFormat("en-GB", compact ? { notation: "compact", maximumFractionDigits: 1 } : { minimumFractionDigits: d, maximumFractionDigits: d });
    bareCache.set(k, f);
  }
  return (amount < 0 ? "−" : "") + f.format(Math.abs(amount));
}

export function fmtBareIn(amount: number, from: Currency, to: Currency, rates: Rates, opts: { smart?: boolean } = {}): string {
  return fmtBare(convert(amount, from, to, rates), to, opts);
}

