// Refresh site/data/fx.json, the offline fallback for exchange rates. Keyless sources only.
import fs from "node:fs";
import { fromErApi, complete } from "../site/js/fx.js";

const file = new URL("../site/data/fx.json", import.meta.url);
try {
  const r = await fromErApi(globalThis.fetch);
  if (!complete(r)) throw new Error("incomplete rates");
  r.snapshot = true;
  fs.writeFileSync(file, JSON.stringify(r, null, 1) + "\n");
  console.log(`fx.json: ${r.source}, ${r.asOf}`);
} catch (e) {
  console.warn(`fx.json not refreshed: ${e.message}. Keeping the existing file.`);
}
