// Saves today's exchange rates to public/data/fx.json as the offline fallback for the app.
// Keyless public APIs only; run with an empty environment so no token can ever reach it.
import fs from "node:fs";
import path from "node:path";

const soft = process.argv.includes("--soft");
const out = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "public", "data", "fx.json");
const WANT = ["RWF", "USD", "EUR", "GBP"];

async function main() {
  if (process.env.OMH_SKIP_SNAPSHOT === "1") return console.log("fx snapshot skipped");
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 10000);
  try {
    const res = await fetch("https://open.er-api.com/v6/latest/PLN", { signal: ctrl.signal });
    const j = await res.json();
    if (j.result !== "success") throw new Error("er-api error");
    const rates = Object.fromEntries(WANT.map((c) => [c, j.rates[c]]));
    if (!WANT.every((c) => typeof rates[c] === "number" && rates[c] > 0)) throw new Error("incomplete rates");
    const data = { base: "PLN", rates, source: "open.er-api.com", sourceUrl: "https://www.exchangerate-api.com", asOf: new Date(j.time_last_update_unix * 1000).toISOString(), fetchedAt: new Date().toISOString(), snapshot: true, status: "snapshot" };
    fs.writeFileSync(out, JSON.stringify(data, null, 1) + "\n");
    console.log("fx snapshot saved", data.asOf);
  } finally {
    clearTimeout(t);
  }
}

main().catch((e) => {
  console.warn(`fx snapshot failed (${e.message}); keeping the committed copy`);
  if (!soft) process.exit(1);
});
