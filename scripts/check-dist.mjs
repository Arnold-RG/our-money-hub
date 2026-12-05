// Refuses to publish if the build output contains anything that looks like a secret.
import fs from "node:fs";
import path from "node:path";

const out = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "dist");
const BAD = [
  /postgres(ql)?:\/\//i, /DATABASE_URL/, /\bnpg_[A-Za-z0-9]{8,}/, /\bgh[pousr]_[A-Za-z0-9]{20,}/, /github_pat_[A-Za-z0-9_]{20,}/,
  /\bre_[A-Za-z0-9]{16,}/, /\brnd_[A-Za-z0-9]{16,}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /\bsk-[A-Za-z0-9]{20,}/, /Authorization\s*:\s*Bearer/i,
];
const files = fs.readdirSync(out, { recursive: true }).map(String).filter((f) => fs.statSync(path.join(out, f)).isFile());
const hits = [];
for (const f of files) {
  if (/\.(woff2?|png|ico)$/.test(f)) continue;
  const text = fs.readFileSync(path.join(out, f), "utf8");
  for (const re of BAD) if (re.test(text)) hits.push(`${f}: ${re}`);
}
if (hits.length) {
  console.error("Refusing to publish, secret-like content found:\n" + hits.join("\n"));
  process.exit(1);
}
console.log(`dist/ ready: ${files.length} files, secret check passed`);
