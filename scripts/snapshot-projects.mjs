// Refresh site/data/projects.json from the public GitHub API (public repos of one user only).
// Runs unauthenticated. Keeps the previous snapshot's details for anything it could not fetch,
// and never throws away a good snapshot because of a rate limit or network error.
import fs from "node:fs";
import { refresh, makeClient } from "../site/js/github.js";

const file = new URL("../site/data/projects.json", import.meta.url);
let prev = null;
try {
  prev = JSON.parse(fs.readFileSync(file, "utf8"));
} catch {
  prev = null;
}

try {
  const fresh = await refresh({ client: makeClient(globalThis.fetch), known: prev?.details || {} });
  if (!fresh.repos.length && prev?.repos?.length) throw new Error("GitHub returned no repos; keeping the old snapshot");
  delete fresh.calls;
  fresh.snapshot = true;
  fs.writeFileSync(file, JSON.stringify(fresh, null, 1) + "\n");
  const missing = fresh.repos.filter((r) => !fresh.details[r.name]?.fetchedAt).length;
  console.log(`projects.json: ${fresh.repos.length} repos${fresh.limited ? `, rate limited (reset ${fresh.limited.resetAt})` : ""}, ${missing} without details`);
} catch (e) {
  console.warn(`projects.json not refreshed: ${e.message}. Keeping ${prev ? "the existing snapshot" : "no snapshot"}.`);
}
