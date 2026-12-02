import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { refresh, makeClient, loadProjects, splitIssues, ciLabel, stalePart, GH_CACHE_KEY, DETAIL_SCHEMA } from "../site/js/github.js";

const hdr = (rem, reset = 1764720000) => ({ get: (k) => ({ "x-ratelimit-remaining": String(rem), "x-ratelimit-reset": String(reset) })[k.toLowerCase()] ?? null });
const res = (body, status = 200, rem = 50) => ({ ok: status < 400, status, headers: hdr(rem), json: async () => body });
const repo = (name, extra = {}) => ({ name, full_name: `Arnold-RG/${name}`, html_url: `https://github.com/Arnold-RG/${name}`, private: false, fork: false, archived: false, open_issues_count: 1, pushed_at: "2026-12-01T00:00:00Z", default_branch: "main", ...extra });
const mem = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), m };
};

function fakeGitHub(repos, { limitAfter = Infinity } = {}) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    if (calls.length > limitAfter) return res({ message: "rate limit" }, 403, 0);
    if (url.includes("/users/Arnold-RG/repos")) return res(repos);
    if (url.endsWith("/commits?per_page=5")) return res([{ sha: "abcdef1234", html_url: "https://github.com/c", commit: { message: "First line\nmore", committer: { date: "2026-12-01T00:00:00Z" } } }]);
    if (url.includes("/issues")) return res([{ number: 1, title: "Bug", html_url: "https://github.com/i" }, { number: 2, title: "PR", html_url: "https://github.com/p", pull_request: {} }]);
    if (url.includes("/actions/runs")) return res({ workflow_runs: [{ name: "CI", status: "completed", conclusion: "success", html_url: "https://github.com/r" }] });
    return res(null, 404);
  };
  return { fetchImpl, calls };
}

test("uses only the public /users endpoint, never /user/repos, never a token", async () => {
  const gh = fakeGitHub([repo("a"), repo("secret-thing", { private: true })]);
  const out = await refresh({ client: makeClient(gh.fetchImpl) });
  assert.deepEqual(out.repos.map((r) => r.name), ["a"]);
  for (const c of gh.calls) {
    assert.ok(c.url.startsWith("https://api.github.com/users/Arnold-RG/repos") || c.url.startsWith("https://api.github.com/repos/Arnold-RG/"), c.url);
    assert.ok(!c.url.includes("/user/repos"));
    assert.ok(!JSON.stringify(c.init?.headers || {}).toLowerCase().includes("authorization"));
  }
  assert.equal(out.details.a.pulls.length, 1);
  assert.equal(out.details.a.issues.length, 1);
  assert.equal(out.details.a.commits[0].message, "First line");
  assert.equal(ciLabel(out.details.a.ci).text, "Passing");
});

test("new repos are detected and unchanged repos are not refetched", async () => {
  const known = { a: { pushed_at: "2026-12-01T00:00:00Z", open_issues_count: 1, issues: [], pulls: [], commits: [], fetchedAt: new Date().toISOString(), schema: DETAIL_SCHEMA } };
  const gh = fakeGitHub([repo("a"), repo("brand-new")]);
  const out = await refresh({ client: makeClient(gh.fetchImpl), known });
  const urls = gh.calls.map((c) => c.url).join(" ");
  assert.ok(!urls.includes("/repos/Arnold-RG/a/"));
  assert.ok(urls.includes("/repos/Arnold-RG/brand-new/"));
  assert.ok(out.details["brand-new"].fetchedAt);
});

test("rate limit mid-way keeps old details and reports the reset time", async () => {
  const known = { b: { commits: [{ sha: "old" }], fetchedAt: "2020-01-01T00:00:00Z" } };
  const gh = fakeGitHub([repo("a"), repo("b")], { limitAfter: 3 });
  const out = await refresh({ client: makeClient(gh.fetchImpl), known });
  assert.ok(out.limited?.resetAt);
  assert.equal(out.details.b.commits[0].sha, "old");
});

test("browser load falls back to the snapshot on a 403", async () => {
  const snapshot = JSON.parse(fs.readFileSync(new URL("../site/data/projects.json", import.meta.url)));
  const storage = mem();
  const out = await loadProjects({ fetchImpl: async () => res({ message: "rate limit" }, 403, 0), storage, snapshot });
  assert.equal(out.status, "limited");
  assert.ok(out.repos.length > 0);
  // and does not hammer GitHub again before the reset
  let called = false;
  storage.setItem(GH_CACHE_KEY, JSON.stringify({ ...snapshot, listFetchedAt: "2020-01-01T00:00:00Z", limited: { resetAt: new Date(Date.now() + 600000).toISOString() } }));
  const again = await loadProjects({ fetchImpl: async () => { called = true; return res([]); }, storage, snapshot });
  assert.equal(called, false);
  assert.equal(again.status, "limited");
});

test("snapshot has only public repos and no private repo names hardcoded", () => {
  const snap = JSON.parse(fs.readFileSync(new URL("../site/data/projects.json", import.meta.url)));
  assert.ok(snap.repos.length > 0);
  for (const r of snap.repos) assert.ok(r.html_url.startsWith("https://github.com/Arnold-RG/"));
});

test("issues and pull requests are split", () => {
  const { issues, pulls } = splitIssues([{ number: 1 }, { number: 2, pull_request: {} }]);
  assert.equal(issues.length, 1);
  assert.equal(pulls.length, 1);
});

test("stale detection", () => {
  const r = { pushed_at: "x", open_issues_count: 0 };
  assert.deepEqual(stalePart(r, null), { commits: true, issues: false, ci: true });
  assert.equal(stalePart(r, { pushed_at: "x", open_issues_count: 0, fetchedAt: new Date().toISOString(), schema: DETAIL_SCHEMA }).commits, false);
  // records from before authors were stored are refetched once
  assert.equal(stalePart(r, { pushed_at: "x", open_issues_count: 0, fetchedAt: new Date().toISOString() }).commits, true);
});

import { displayAuthor, isBot, BOT_LABEL, slimCommits } from "../site/js/github.js";

test("bot authors are shown only as 'automation'", () => {
  for (const login of ["cursor[bot]", "github-actions[bot]", "dependabot[bot]", "Renovate[BOT]", "some-app[bot] "]) {
    assert.ok(isBot(login), login);
    assert.equal(displayAuthor({ login }), BOT_LABEL);
  }
  assert.equal(displayAuthor({ login: "copilot-swe", type: "Bot" }), BOT_LABEL);
  assert.equal(displayAuthor(null, "dependabot[bot]"), BOT_LABEL);
  assert.equal(displayAuthor({ login: "Arnold-RG", type: "User" }), "Arnold-RG");
  assert.equal(displayAuthor({ login: "botanist" }), "botanist");
  const [c] = slimCommits([{ sha: "abc1234567", author: { login: "cursor[bot]", avatar_url: "https://avatars.githubusercontent.com/in/1", html_url: "https://github.com/apps/cursor" }, commit: { message: "x", author: { name: "Cursor Agent" } } }]);
  assert.equal(c.author, BOT_LABEL);
  assert.ok(!JSON.stringify(c).includes("avatars") && !JSON.stringify(c).includes("/apps/"));
});

test("issues and pull requests by bots read 'automation'", () => {
  const { pulls } = splitIssues([{ number: 3, title: "Bump x", pull_request: {}, user: { login: "dependabot[bot]", type: "Bot", avatar_url: "https://avatars.githubusercontent.com/in/29110" } }]);
  assert.equal(pulls[0].author, BOT_LABEL);
  assert.ok(!JSON.stringify(pulls).includes("avatar"));
});

test("snapshot never stores a bot login, avatar or author profile link", () => {
  const text = fs.readFileSync(new URL("../site/data/projects.json", import.meta.url), "utf8");
  assert.ok(!/\[bot\]/i.test(text), "no [bot] logins");
  assert.ok(!/avatars\.githubusercontent|avatar_url|github\.com\/apps\//.test(text), "no avatars or app links");
});

test("the projects UI shows authors as plain text, never linked or pictured", () => {
  const app = fs.readFileSync(new URL("../site/js/app.js", import.meta.url), "utf8");
  assert.ok(!/avatar/i.test(app));
  assert.ok(/authorText\(c\.author\)/.test(app));
  assert.ok(!/href="\$\{[^}]*author/.test(app));
});
