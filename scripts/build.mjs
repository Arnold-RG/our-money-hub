// Static build: optionally refresh the public snapshots, copy site/ to dist/, then refuse to
// publish anything that looks like a secret or a server connection string.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const src = path.join(root, "site");
const out = path.join(root, "dist");

if (process.env.OMH_SKIP_SNAPSHOT !== "1") {
  for (const s of ["snapshot-fx.mjs", "snapshot-projects.mjs"]) {
    try {
      // Snapshots run with an empty environment so no token can ever reach them.
      execFileSync(process.execPath, [path.join(root, "scripts", s)], { stdio: "inherit", env: { PATH: process.env.PATH }, timeout: 120000 });
    } catch {
      console.warn(`${s} failed; using the committed snapshot`);
    }
  }
}

fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(src, out, { recursive: true });

const BAD = [
  /postgres(ql)?:\/\//i,
  /DATABASE_URL/,
  /\bnpg_[A-Za-z0-9]{8,}/,
  /\bgh[pousr]_[A-Za-z0-9]{20,}/,
  /github_pat_[A-Za-z0-9_]{20,}/,
  /\bre_[A-Za-z0-9]{16,}/,
  /\brnd_[A-Za-z0-9]{16,}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /Authorization\s*:/i,
  /api\.github\.com\/user\/repos/,
];
const hits = [];
for (const f of fs.readdirSync(out, { recursive: true })) {
  const p = path.join(out, f);
  if (!fs.statSync(p).isFile()) continue;
  const text = fs.readFileSync(p, "utf8");
  for (const re of BAD) if (re.test(text)) hits.push(`${f}: ${re}`);
}
if (hits.length) {
  console.error("Refusing to publish, secret-like content found:\n" + hits.join("\n"));
  process.exit(1);
}
const files = fs.readdirSync(out, { recursive: true }).filter((f) => fs.statSync(path.join(out, f)).isFile());
console.log(`dist/ ready: ${files.length} files, secret check passed`);
