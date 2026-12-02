// Currencies and money formatting. Rates are "units of X per 1 PLN".
export const CURRENCIES = ["PLN", "RWF", "USD", "EUR", "GBP"];
export const CURRENCY_NAMES = { PLN: "Polish złoty", RWF: "Rwandan franc", USD: "US dollar", EUR: "Euro", GBP: "Pound sterling" };
const DECIMALS = { RWF: 0 };

export function decimals(cur) {
  return DECIMALS[cur] ?? 2;
}

export function convert(amount, from, to, rates) {
  if (from === to) return amount;
  const f = from === "PLN" ? 1 : rates?.[from];
  const t = to === "PLN" ? 1 : rates?.[to];
  if (!f || !t) return null;
  return (amount / f) * t;
}

export function format(amount, cur) {
  if (amount == null || Number.isNaN(amount)) return "—";
  const d = decimals(cur);
  return new Intl.NumberFormat("en-GB", { style: "currency", currency: cur, minimumFractionDigits: d, maximumFractionDigits: d }).format(amount);
}

export function formatCompact(amount, cur) {
  if (amount == null || Number.isNaN(amount)) return "—";
  if (Math.abs(amount) < 100000) return format(amount, cur);
  return new Intl.NumberFormat("en-GB", { style: "currency", currency: cur, notation: "compact", maximumFractionDigits: 1 }).format(amount);
}

// Sum a list of {amount, currency} into one currency. Returns {total, missing}.
export function sumIn(items, to, rates) {
  let total = 0;
  let missing = 0;
  for (const it of items) {
    const v = convert(it.amount, it.currency, to, rates);
    if (v == null) missing += 1;
    else total += v;
  }
  return { total, missing };
}
