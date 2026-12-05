// One build command for Render and for local use: install if needed, refresh the rate snapshot,
// type-check, bundle with Vite, then check the output for secrets.
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const run = (cmd, env = process.env) => execSync(cmd, { cwd: root, stdio: "inherit", env });
if (!fs.existsSync(path.join(root, "node_modules", ".bin", "vite"))) run("npm ci --include=dev --no-audit --no-fund");
run("node scripts/snapshot-fx.mjs --soft", { PATH: process.env.PATH, OMH_SKIP_SNAPSHOT: process.env.OMH_SKIP_SNAPSHOT ?? "" });
run("npx tsc --noEmit");
run("npx vite build");
run("node scripts/check-dist.mjs");
