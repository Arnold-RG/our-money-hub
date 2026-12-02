// Public GitHub data for one user, unauthenticated, public repos only.
// Never sends a token. Uses only /users/{user}/repos and /repos/{user}/{repo}/... endpoints.
export const GH_USER = "Arnold-RG";
export const GH_API = "https://api.github.com";
export const GH_CACHE_KEY = "omh-gh-v1";
export const LIST_TTL_MS = 10 * 60 * 1000;
export const DETAIL_TTL_MS = 6 * 60 * 60 * 1000;
export const RESERVE = 3;
export const DETAIL_SCHEMA = 2; // 2: authors stored as display names, bots shown as "automation"
export const BOT_LABEL = "automation";

// Bots and automated accounts are never named, linked or pictured: they show as "automation".
export function isBot(login, type) {
  return type === "Bot" || /\[bot\]$/i.test(String(login || "").trim());
}
export function displayAuthor(user, fallbackName) {
  const login = user?.login || null;
  if (isBot(login, user?.type) || isBot(fallbackName)) return BOT_LABEL;
  return login || (fallbackName ? String(fallbackName).slice(0, 60) : null);
} // leave a few calls for the visitor's other GitHub tabs

export class RateLimited extends Error {
  constructor(resetAt) {
    super("GitHub rate limit reached");
    this.resetAt = resetAt;
  }
}

export function readLimit(headers) {
  const rem = headers?.get?.("x-ratelimit-remaining");
  const reset = headers?.get?.("x-ratelimit-reset");
  return {
    remaining: rem == null ? null : Number(rem),
    resetAt: reset ? new Date(Number(reset) * 1000).toISOString() : null,
  };
}

export function makeClient(fetchImpl = globalThis.fetch) {
  const state = { remaining: null, resetAt: null, calls: 0 };
  async function get(path) {
    if (state.remaining != null && state.remaining <= RESERVE) throw new RateLimited(state.resetAt);
    const res = await fetchImpl(GH_API + path, { headers: { Accept: "application/vnd.github+json" } });
    state.calls += 1;
    const lim = readLimit(res.headers);
    if (lim.remaining != null) state.remaining = lim.remaining;
    if (lim.resetAt) state.resetAt = lim.resetAt;
    if (res.status === 403 || res.status === 429) {
      if (state.remaining === 0 || res.status === 429) throw new RateLimited(state.resetAt);
      throw new Error(`GitHub refused (${res.status})`);
    }
    if (res.status === 404 || res.status === 409) return null; // empty repo or no access
    if (!res.ok) throw new Error(`GitHub error ${res.status}`);
    return res.json();
  }
  return { get, state };
}

export function slimRepo(r) {
  return {
    name: r.name,
    full_name: r.full_name,
    html_url: r.html_url,
    homepage: r.homepage || null,
    description: r.description || null,
    language: r.language || null,
    fork: !!r.fork,
    archived: !!r.archived,
    default_branch: r.default_branch,
    open_issues_count: r.open_issues_count ?? 0,
    stargazers_count: r.stargazers_count ?? 0,
    pushed_at: r.pushed_at,
    updated_at: r.updated_at,
  };
}

export function splitIssues(items) {
  const issues = [];
  const pulls = [];
  for (const it of items || []) {
    const slim = { number: it.number, title: it.title, html_url: it.html_url, created_at: it.created_at, draft: !!it.draft, author: displayAuthor(it.user) };
    if (it.pull_request) pulls.push(slim);
    else issues.push(slim);
  }
  return { issues, pulls };
}

export function slimCommits(list) {
  return (list || []).slice(0, 5).map((c) => ({
    sha: c.sha?.slice(0, 7),
    message: (c.commit?.message || "").split("\n")[0].slice(0, 140),
    date: c.commit?.committer?.date || c.commit?.author?.date || null,
    html_url: c.html_url,
    author: displayAuthor(c.author, c.commit?.author?.name),
  }));
}

export function slimRun(j) {
  const r = j?.workflow_runs?.[0];
  if (!r) return null;
  return { name: r.name, status: r.status, conclusion: r.conclusion, html_url: r.html_url, created_at: r.created_at, branch: r.head_branch };
}

export function ciLabel(run) {
  if (!run) return { text: "No CI", tone: "muted" };
  if (run.status !== "completed") return { text: "Running", tone: "warn" };
  if (run.conclusion === "success") return { text: "Passing", tone: "ok" };
  if (run.conclusion === "failure" || run.conclusion === "timed_out") return { text: "Failing", tone: "bad" };
  return { text: run.conclusion || "Done", tone: "muted" };
}

// Which detail parts need fetching, given the fresh list entry and what we already have.
export function stalePart(repo, prev, now = Date.now()) {
  if (!prev) return { commits: true, issues: repo.open_issues_count > 0, ci: true };
  if (prev.schema !== DETAIL_SCHEMA) return { commits: true, issues: repo.open_issues_count > 0, ci: !prev.ci && !prev.fetchedAt };
  const old = !prev.fetchedAt || now - Date.parse(prev.fetchedAt) > DETAIL_TTL_MS;
  const pushed = prev.pushed_at !== repo.pushed_at;
  return {
    commits: pushed || old,
    issues: repo.open_issues_count > 0 && (prev.open_issues_count !== repo.open_issues_count || old || !prev.issues),
    ci: pushed || old,
  };
}

// Refresh list + details. `known` maps repo name -> previous detail record (from cache or snapshot).
export async function refresh({ client, known = {}, now = Date.now(), maxRepos = Infinity }) {
  const list = await client.get(`/users/${GH_USER}/repos?per_page=100&sort=pushed&type=owner`);
  const repos = (list || []).filter((r) => r.private === false).map(slimRepo);
  const details = {};
  let limited = null;
  let n = 0;
  for (const repo of repos) {
    const prev = known[repo.name];
    const need = stalePart(repo, prev, now);
    const rec = { ...(prev || {}), pushed_at: repo.pushed_at, open_issues_count: repo.open_issues_count };
    if (repo.open_issues_count === 0) {
      rec.issues = [];
      rec.pulls = [];
    }
    if (!limited && n < maxRepos && (need.commits || need.issues || need.ci)) {
      n += 1;
      try {
        const base = `/repos/${GH_USER}/${encodeURIComponent(repo.name)}`;
        if (need.commits) rec.commits = slimCommits(await client.get(`${base}/commits?per_page=5`));
        if (need.issues) Object.assign(rec, splitIssues(await client.get(`${base}/issues?state=open&per_page=20`)));
        if (need.ci) rec.ci = slimRun(await client.get(`${base}/actions/runs?per_page=1`));
        rec.fetchedAt = new Date(now).toISOString();
        rec.schema = DETAIL_SCHEMA;
      } catch (e) {
        if (e instanceof RateLimited) limited = e;
        else rec.error = String(e.message || e);
      }
    }
    details[repo.name] = rec;
  }
  return { user: GH_USER, repos, details, listFetchedAt: new Date(now).toISOString(), limited: limited ? { resetAt: limited.resetAt } : null, calls: client.state.calls };
}

// Browser: combine cache, bundled snapshot and live data.
export async function loadProjects({ fetchImpl = globalThis.fetch, storage = globalThis.localStorage, snapshot = null, force = false, now = Date.now() } = {}) {
  let cached = null;
  try {
    cached = JSON.parse(storage?.getItem(GH_CACHE_KEY) || "null");
  } catch {
    cached = null;
  }
  const base = newer(cached, snapshot);
  if (!force && cached && now - Date.parse(cached.listFetchedAt) < LIST_TTL_MS) return { ...cached, status: "cached" };
  if (!force && cached?.limited?.resetAt && Date.parse(cached.limited.resetAt) > now) return { ...base, status: "limited", limited: cached.limited };
  const known = { ...(snapshot?.details || {}), ...(cached?.details || {}) };
  try {
    const fresh = await refresh({ client: makeClient(fetchImpl), known, now });
    try {
      storage?.setItem(GH_CACHE_KEY, JSON.stringify(fresh));
    } catch {
      /* ignore */
    }
    return { ...fresh, status: fresh.limited ? "partial" : "live" };
  } catch (e) {
    const limited = e instanceof RateLimited ? { resetAt: e.resetAt } : null;
    if (limited && cached) {
      try {
        storage?.setItem(GH_CACHE_KEY, JSON.stringify({ ...cached, limited }));
      } catch {
        /* ignore */
      }
    }
    if (base) return { ...base, status: limited ? "limited" : "offline", limited, error: String(e.message || e) };
    return { user: GH_USER, repos: [], details: {}, listFetchedAt: null, status: "unavailable", limited, error: String(e.message || e) };
  }
}

function newer(a, b) {
  if (!a) return b;
  if (!b) return a;
  return Date.parse(a.listFetchedAt || 0) >= Date.parse(b.listFetchedAt || 0) ? a : b;
}
