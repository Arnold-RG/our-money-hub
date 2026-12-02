import { CURRENCIES, CURRENCY_NAMES, convert, format, formatCompact, decimals } from "./money.js";
import { loadRates } from "./fx.js";
import { loadProjects, ciLabel, displayAuthor } from "./github.js";
import { load, save, reset, nextId } from "./store.js";
import { CATEGORIES } from "./demo-data.js";
import { monthsBack, monthSummary, byCategory, budgetStatus, monthlyEquivalent, nextRenewal, goalStatus, netWorth } from "./calc.js";
import { h, raw, safeUrl } from "./html.js";

const PAGES = [
  { id: "dashboard", label: "Dashboard", icon: "home", tab: true },
  { id: "money", label: "Money", icon: "list", tab: true },
  { id: "budgets", label: "Budgets", icon: "gauge", tab: true },
  { id: "pl", label: "Savings & P/L", icon: "chart" },
  { id: "subscriptions", label: "Subscriptions", icon: "repeat" },
  { id: "future", label: "Future projects", icon: "flag" },
  { id: "projects", label: "GitHub projects", icon: "code", tab: true, tabLabel: "Projects" },
  { id: "settings", label: "Settings", icon: "cog" },
];

const ICONS = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  list: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  gauge: '<path d="M12 14l4-4"/><path d="M3.5 18a9 9 0 1 1 17 0"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  repeat: '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
  flag: '<path d="M5 22V4M5 4h11l-2 4 2 4H5"/>',
  code: '<path d="M8 6l-6 6 6 6M16 6l6 6-6 6"/>',
  cog: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
};
const icon = (name) => raw(`<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[name]}</svg>`);

const PREF_KEY = "omh-prefs-v1";
const state = {
  data: load(),
  cur: "PLN",
  fx: { rates: {}, status: "loading" },
  gh: null,
  ghLoading: false,
  snapshotFx: null,
  snapshotGh: null,
  filter: { month: "", type: "all", q: "" },
  ghQuery: "",
  month: "",
};
try {
  const p = JSON.parse(localStorage.getItem(PREF_KEY) || "{}");
  if (CURRENCIES.includes(p.cur)) state.cur = p.cur;
} catch {
  /* ignore */
}

const today = () => new Date();
const calendarMonth = () => today().toISOString().slice(0, 7);
// The month the dashboard looks at: chosen by the visitor, else the latest month with income.
const thisMonth = () => {
  if (state.month) return state.month;
  const cur = calendarMonth();
  const withIncome = state.data.transactions.filter((t) => t.type === "income" && t.date.slice(0, 7) <= cur).map((t) => t.date.slice(0, 7)).sort();
  return withIncome.length ? withIncome[withIncome.length - 1] : cur;
};
const monthPicker = () => {
  const ms = [...new Set([calendarMonth(), ...state.data.transactions.map((t) => t.date.slice(0, 7))])].sort().reverse().slice(0, 12);
  const sel = thisMonth();
  return h`<label class="month-pick">Month<select data-act-change="month">${ms.map((m) => h`<option value="${m}"${raw(m === sel ? " selected" : "")}>${monthName(m)}</option>`)}</select></label>`;
};
const rates = () => state.fx.rates;
const money = (amount, from) => format(convert(amount, from, state.cur, rates()), state.cur);
const monthName = (key, style = "long") => new Date(key + "-01T00:00:00Z").toLocaleDateString("en-GB", { month: style, year: "numeric", timeZone: "UTC" });
const shortDate = (iso) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—");
const ago = (iso) => {
  if (!iso) return "—";
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 90) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
};
const persist = () => save(state.data);

// ---------- shell ----------
function route() {
  const hash = location.hash.replace(/^#\/?/, "") || "dashboard";
  const [id, query] = hash.split("?");
  return { id: PAGES.some((p) => p.id === id) || id === "more" ? id : "dashboard", params: new URLSearchParams(query || "") };
}

function renderNav(active) {
  document.getElementById("side-nav").innerHTML = PAGES.map((p) =>
    h`<a href="#/${p.id}" class="nav-item${p.id === active ? " active" : ""}"${raw(p.id === active ? ' aria-current="page"' : "")}>${icon(p.icon)}<span>${p.label}</span></a>`.s
  ).join("");
  const tabs = PAGES.filter((p) => p.tab);
  const moreActive = !tabs.some((p) => p.id === active);
  document.getElementById("tabbar").innerHTML =
    tabs.map((p) => h`<a href="#/${p.id}" class="tab${p.id === active ? " active" : ""}"${raw(p.id === active ? ' aria-current="page"' : "")}>${icon(p.icon)}<span>${p.tabLabel || p.label}</span></a>`.s).join("") +
    h`<a href="#/more" class="tab${moreActive ? " active" : ""}"${raw(moreActive ? ' aria-current="page"' : "")}>${icon("more")}<span>More</span></a>`.s;
}

function renderCurrency() {
  const sel = document.getElementById("currency");
  sel.innerHTML = CURRENCIES.map((c) => h`<option value="${c}"${raw(c === state.cur ? " selected" : "")}>${c}</option>`.s).join("");
}

function renderFooter() {
  const f = state.fx;
  const el = document.getElementById("fx-foot");
  if (!f.asOf) el.textContent = f.status === "loading" ? "Loading exchange rates…" : "Exchange rates unavailable";
  else el.textContent = `Rates: ${f.source}, ${shortDate(f.asOf)}${f.status === "snapshot" ? " (saved copy)" : f.status === "stale" ? " (offline copy)" : ""}`;
}

function render() {
  const { id, params } = route();
  const page = PAGES.find((p) => p.id === id) || { label: "More" };
  document.getElementById("page-title").textContent = page.label;
  document.title = `${page.label} · Our Money Hub demo`;
  renderNav(id);
  const main = document.getElementById("main");
  main.innerHTML = (VIEWS[id] || VIEWS.dashboard)(params).s;
  applyBars(main);
  renderFooter();
  if (id === "projects" || id === "dashboard") ensureProjects();
}

function applyBars(root) {
  root.querySelectorAll("[data-w]").forEach((el) => el.style.setProperty("--w", `${Math.max(0, Math.min(100, Number(el.dataset.w)))}%`));
  root.querySelectorAll("[data-hgt]").forEach((el) => el.style.setProperty("--h", `${Math.max(2, Math.min(100, Number(el.dataset.hgt)))}%`));
}

// ---------- shared bits ----------
const kpi = (label, value, sub, tone = "") => h`<div class="kpi ${tone}"><p class="kpi-label">${label}</p><p class="kpi-value">${value}</p><p class="kpi-sub">${sub}</p></div>`;
const bar = (pct, tone) => h`<div class="bar ${tone}" role="presentation"><span data-w="${Math.round(pct * 100)}"></span></div>`;
const empty = (text) => h`<p class="empty">${text}</p>`;
const signed = (v) => (v == null ? "—" : `${v >= 0 ? "+" : "−"}${format(Math.abs(v), state.cur)}`);
const typeLabel = { income: "Income", expense: "Expense", saving: "Saving" };

function kpiRow(month) {
  const r = rates();
  const now = monthSummary(state.data.transactions, month, state.cur, r);
  const prevKey = monthsBack(new Date(month + "-01T00:00:00Z"), 2)[0];
  const prev = monthSummary(state.data.transactions, prevKey, state.cur, r);
  const delta = (a, b) => (b ? `${a >= b ? "▲" : "▼"} ${Math.abs(Math.round(((a - b) / Math.abs(b)) * 100))}% vs ${monthName(prevKey, "short")}` : "No earlier month");
  return h`<section class="kpis" aria-label="This month">
    ${kpi("Income", format(now.income, state.cur), delta(now.income, prev.income), "pos")}
    ${kpi("Expenses", format(now.expenses, state.cur), delta(now.expenses, prev.expenses), "neg")}
    ${kpi("Savings", format(now.savings, state.cur), delta(now.savings, prev.savings), "acc")}
    ${kpi("Profit / loss", signed(now.pl), "Income − expenses − savings", now.pl >= 0 ? "pos" : "neg")}
  </section>`;
}

function txRow(t, actions = true) {
  const cls = t.type === "income" ? "pos" : t.type === "saving" ? "acc" : "neg";
  const sign = t.type === "income" ? "+" : "−";
  const other = t.currency !== state.cur ? h`<span class="orig">${format(t.amount, t.currency)}</span>` : "";
  return h`<li class="tx">
    <div class="tx-main"><span class="tx-label">${t.label}</span><span class="tx-meta">${shortDate(t.date)} · ${t.category} · ${t.account || ""}</span></div>
    <div class="tx-amt ${cls}"><span>${sign}${money(t.amount, t.currency).replace("-", "")}</span>${other}</div>
    ${actions ? h`<button class="icon-btn" data-act="del-tx" data-id="${t.id}" aria-label="Delete ${t.label}, ${shortDate(t.date)}">×</button>` : ""}
  </li>`;
}

// ---------- views ----------
const VIEWS = {
  dashboard() {
    const m = thisMonth();
    const r = rates();
    const cats = byCategory(state.data.transactions, m, state.cur, r).slice(0, 6);
    const maxCat = cats[0]?.total || 1;
    const budgets = state.data.budgets.map((b) => budgetStatus(b, state.data.transactions, m, r)).sort((a, b) => b.pct - a.pct).slice(0, 4);
    const subs = state.data.subscriptions.map((s) => ({ ...s, next: nextRenewal(s, today()) })).sort((a, b) => (a.next < b.next ? -1 : 1)).slice(0, 4);
    const goals = state.data.goals.map((g) => goalStatus(g, today()));
    const nw = netWorth(state.data.accounts, state.cur, r);
    const recent = state.data.transactions.slice(0, 5);
    return h`
      <div class="lede-row"><p class="lede">${monthName(m)} at a glance, in <strong>${CURRENCY_NAMES[state.cur]}</strong>.</p>${monthPicker()}</div>
      ${kpiRow(m)}
      <section class="board" aria-label="Board">
        <article class="list">
          <header class="list-head"><h2>Net worth</h2><a href="#/money" class="list-link">Accounts</a></header>
          <p class="big">${format(nw.total, state.cur)}</p>
          <ul class="mini">${state.data.accounts.map((a) => h`<li><span>${a.name}</span><span class="num">${money(a.balance, a.currency)}</span></li>`)}</ul>
        </article>
        <article class="list">
          <header class="list-head"><h2>Spending by category</h2><a href="#/pl" class="list-link">P/L</a></header>
          ${cats.length ? h`<ul class="cats">${cats.map((c) => h`<li><div class="cat-row"><span>${c.category}</span><span class="num">${format(c.total, state.cur)}</span></div>${bar(c.total / maxCat, "acc")}</li>`)}</ul>` : empty("No spending yet this month.")}
        </article>
        <article class="list">
          <header class="list-head"><h2>Budgets</h2><a href="#/budgets" class="list-link">See all</a></header>
          <ul class="cats">${budgets.map((b) => h`<li><div class="cat-row"><span>${b.category}</span><span class="num">${Math.round(b.pct * 100)}%</span></div>${bar(b.pct, b.tone)}</li>`)}</ul>
        </article>
        <article class="list">
          <header class="list-head"><h2>Recent activity</h2><a href="#/money" class="list-link">See all</a></header>
          <ul class="txs compact">${recent.map((t) => txRow(t, false))}</ul>
        </article>
        <article class="list">
          <header class="list-head"><h2>Next renewals</h2><a href="#/subscriptions" class="list-link">See all</a></header>
          <ul class="mini">${subs.map((s) => h`<li><span>${s.name}<small>${shortDate(s.next)}</small></span><span class="num">${money(s.amount, s.currency)}</span></li>`)}</ul>
        </article>
        <article class="list">
          <header class="list-head"><h2>Future projects</h2><a href="#/future" class="list-link">See all</a></header>
          <ul class="cats">${goals.map((g) => h`<li><div class="cat-row"><span>${g.name}</span><span class="num">${Math.round(g.pct * 100)}%</span></div>${bar(g.pct, g.done ? "ok" : "acc")}</li>`)}</ul>
        </article>
        <article class="list list-wide">
          <header class="list-head"><h2>GitHub projects</h2><a href="#/projects" class="list-link">See all</a></header>
          ${ghSummary()}
        </article>
      </section>`;
  },

  money(params) {
    const months = [...new Set(state.data.transactions.map((t) => t.date.slice(0, 7)))].sort().reverse();
    const f = state.filter;
    const q = f.q.trim().toLowerCase();
    const list = state.data.transactions.filter((t) => (!f.month || t.date.startsWith(f.month)) && (f.type === "all" || t.type === f.type) && (!q || `${t.label} ${t.category}`.toLowerCase().includes(q)));
    const open = params.get("add") === "1";
    const allCats = [...CATEGORIES.income, ...CATEGORIES.expense, ...CATEGORIES.saving];
    return h`
      <details class="card add-card"${raw(open ? " open" : "")}>
        <summary>Add income, expense or saving</summary>
        <form id="tx-form" class="form-grid">
          <label>Type<select name="type" required><option value="expense">Expense</option><option value="income">Income</option><option value="saving">Saving</option></select></label>
          <label>Amount<input name="amount" type="number" inputmode="decimal" min="0.01" step="0.01" required></label>
          <label>Currency<select name="currency">${CURRENCIES.map((c) => h`<option${raw(c === state.cur ? " selected" : "")}>${c}</option>`)}</select></label>
          <label>Category<select name="category">${allCats.map((c) => h`<option>${c}</option>`)}</select></label>
          <label class="span2">What was it?<input name="label" maxlength="80" required placeholder="e.g. Weekly groceries"></label>
          <label>Date<input name="date" type="date" required value="${today().toISOString().slice(0, 10)}"></label>
          <label>Account<select name="account">${state.data.accounts.map((a) => h`<option>${a.name}</option>`)}</select></label>
          <div class="span2 form-actions"><button class="btn btn-primary" type="submit">Save</button><span class="hint">Saved in this browser only.</span></div>
        </form>
      </details>
      <section class="card">
        <div class="filters">
          <label>Month<select data-filter="month"><option value="">All months</option>${months.map((m) => h`<option value="${m}"${raw(m === f.month ? " selected" : "")}>${monthName(m)}</option>`)}</select></label>
          <label>Type<select data-filter="type">${["all", "income", "expense", "saving"].map((t) => h`<option value="${t}"${raw(t === f.type ? " selected" : "")}>${t === "all" ? "All types" : typeLabel[t]}</option>`)}</select></label>
          <label class="grow">Search<input type="search" data-filter="q" value="${f.q}" placeholder="Label or category"></label>
        </div>
        <p class="count">${list.length} ${list.length === 1 ? "entry" : "entries"}</p>
        ${list.length ? h`<ul class="txs">${list.map((t) => txRow(t))}</ul>` : empty("Nothing matches these filters.")}
      </section>
      <section class="card">
        <h2>Accounts</h2>
        <ul class="mini">${state.data.accounts.map((a) => h`<li><span>${a.name}<small>${a.kind} · ${a.currency}</small></span><span class="num">${money(a.balance, a.currency)}</span></li>`)}</ul>
      </section>`;
  },

  budgets() {
    const m = thisMonth();
    const list = state.data.budgets.map((b) => budgetStatus(b, state.data.transactions, m, rates()));
    const used = new Set(state.data.budgets.map((b) => b.category));
    const free = CATEGORIES.expense.filter((c) => !used.has(c));
    return h`
      <div class="lede-row"><p class="lede">Spending limits for ${monthName(m)}. Each budget keeps its own currency.</p>${monthPicker()}</div>
      <section class="grid-cards">${list.map((b) => h`
        <article class="card budget">
          <header class="row-between"><h2>${b.category}</h2><span class="pill ${b.tone}">${b.tone === "bad" ? "Over" : b.tone === "warn" ? "Close" : "On track"}</span></header>
          <p class="big">${format(b.spent, b.currency)} <small>of ${format(b.limit, b.currency)}</small></p>
          ${bar(b.pct, b.tone)}
          <p class="muted">${b.left >= 0 ? `${format(b.left, b.currency)} left` : `${format(-b.left, b.currency)} over`}${b.currency !== state.cur ? ` · ≈ ${money(b.limit, b.currency)} limit` : ""}</p>
          <form class="inline-form" data-form="budget" data-id="${b.id}">
            <label>New limit (${b.currency})<input name="limit" type="number" min="0" step="${decimals(b.currency) ? "0.01" : "1"}" value="${b.limit}" inputmode="decimal"></label>
            <button class="btn" type="submit">Update</button>
            <button class="btn btn-ghost" type="button" data-act="del-budget" data-id="${b.id}" aria-label="Remove ${b.category} budget">Remove</button>
          </form>
        </article>`)}
      </section>
      ${free.length ? h`<form class="card form-grid" data-form="new-budget">
        <h2 class="span2">Add a budget</h2>
        <label>Category<select name="category">${free.map((c) => h`<option>${c}</option>`)}</select></label>
        <label>Monthly limit<input name="limit" type="number" min="1" step="0.01" required inputmode="decimal"></label>
        <label>Currency<select name="currency">${CURRENCIES.map((c) => h`<option${raw(c === state.cur ? " selected" : "")}>${c}</option>`)}</select></label>
        <div class="form-actions"><button class="btn btn-primary" type="submit">Add budget</button></div>
      </form>` : ""}`;
  },

  pl() {
    const ms = monthsBack(today(), 6);
    const rows = ms.map((m) => monthSummary(state.data.transactions, m, state.cur, rates()));
    const max = Math.max(1, ...rows.flatMap((r) => [r.income, r.expenses + r.savings]));
    const tot = rows.reduce((a, r) => ({ income: a.income + r.income, expenses: a.expenses + r.expenses, savings: a.savings + r.savings, pl: a.pl + r.pl }), { income: 0, expenses: 0, savings: 0, pl: 0 });
    const rate = tot.income ? Math.round(((tot.savings) / tot.income) * 100) : 0;
    const cats = byCategory(state.data.transactions, thisMonth(), state.cur, rates());
    return h`
      <section class="kpis" aria-label="Last 6 months">
        ${kpi("Income, 6 months", format(tot.income, state.cur), "Salary and freelance", "pos")}
        ${kpi("Expenses, 6 months", format(tot.expenses, state.cur), "Everything spent", "neg")}
        ${kpi("Saved, 6 months", format(tot.savings, state.cur), `${rate}% of income`, "acc")}
        ${kpi("Profit / loss", signed(tot.pl), "After savings", tot.pl >= 0 ? "pos" : "neg")}
      </section>
      <section class="card">
        <h2>Income vs spending and saving</h2>
        <div class="chart" role="img" aria-label="Bar chart of income against spending plus saving for the last six months">
          ${rows.map((r) => h`<div class="chart-col"><div class="bars"><span class="b-in" data-hgt="${(r.income / max) * 100}"></span><span class="b-out" data-hgt="${((r.expenses + r.savings) / max) * 100}"></span></div><span class="chart-x">${monthName(r.month, "short").split(" ")[0]}</span></div>`)}
        </div>
        <p class="legend"><span class="key k-in"></span>Income <span class="key k-out"></span>Expenses + savings</p>
      </section>
      <section class="card">
        <h2>Month by month</h2>
        <div class="table-wrap"><table class="stack">
          <thead><tr><th scope="col">Month</th><th scope="col">Income</th><th scope="col">Expenses</th><th scope="col">Savings</th><th scope="col">P/L</th></tr></thead>
          <tbody>${rows.slice().reverse().map((r) => h`<tr><th scope="row">${monthName(r.month, "short")}</th><td data-label="Income">${formatCompact(r.income, state.cur)}</td><td data-label="Expenses">${formatCompact(r.expenses, state.cur)}</td><td data-label="Savings">${formatCompact(r.savings, state.cur)}</td><td data-label="P/L" class="${r.pl >= 0 ? "pos" : "neg"}">${signed(r.pl)}</td></tr>`)}</tbody>
        </table></div>
      </section>
      <section class="card">
        <h2>Where the money went in ${monthName(thisMonth())}</h2>
        ${cats.length ? h`<ul class="cats">${cats.map((c) => h`<li><div class="cat-row"><span>${c.category}</span><span class="num">${format(c.total, state.cur)}</span></div>${bar(c.total / cats[0].total, "acc")}</li>`)}</ul>` : empty("No spending yet this month.")}
      </section>`;
  },

  subscriptions() {
    const list = state.data.subscriptions.map((s) => ({ ...s, next: nextRenewal(s, today()), monthly: monthlyEquivalent(s) })).sort((a, b) => (a.next < b.next ? -1 : 1));
    const monthly = list.reduce((s, x) => s + (convert(x.monthly, x.currency, state.cur, rates()) ?? 0), 0);
    return h`
      <section class="kpis two" aria-label="Subscriptions">
        ${kpi("Per month", format(monthly, state.cur), `${list.length} subscriptions`, "neg")}
        ${kpi("Per year", format(monthly * 12, state.cur), "Yearly plans spread monthly", "neg")}
      </section>
      <section class="card">
        <ul class="mini big-rows">${list.map((s) => h`<li>
          <span>${s.name}<small>${s.cycle === "yearly" ? "Yearly" : "Monthly"} · next ${shortDate(s.next)}</small></span>
          <span class="num">${money(s.amount, s.currency)}${s.currency !== state.cur ? h`<small>${format(s.amount, s.currency)}</small>` : ""}</span>
          <button class="icon-btn" data-act="del-sub" data-id="${s.id}" aria-label="Remove ${s.name}">×</button>
        </li>`)}</ul>
      </section>
      <form class="card form-grid" data-form="new-sub">
        <h2 class="span2">Add a subscription</h2>
        <label class="span2">Name<input name="name" required maxlength="60"></label>
        <label>Amount<input name="amount" type="number" min="0.01" step="0.01" required inputmode="decimal"></label>
        <label>Currency<select name="currency">${CURRENCIES.map((c) => h`<option${raw(c === state.cur ? " selected" : "")}>${c}</option>`)}</select></label>
        <label>Billing<select name="cycle"><option value="monthly">Monthly</option><option value="yearly">Yearly</option></select></label>
        <label>Renews on day<input name="day" type="number" min="1" max="28" value="1" required></label>
        <div class="span2 form-actions"><button class="btn btn-primary" type="submit">Add</button></div>
      </form>`;
  },

  future() {
    const goals = state.data.goals.map((g) => goalStatus(g, today()));
    const planned = goals.reduce((s, g) => s + (convert(g.target, g.currency, state.cur, rates()) ?? 0), 0);
    const funded = goals.reduce((s, g) => s + (convert(g.saved, g.currency, state.cur, rates()) ?? 0), 0);
    return h`
      <section class="kpis three" aria-label="Future projects">
        ${kpi("Planned", format(planned, state.cur), `${goals.length} projects`, "acc")}
        ${kpi("Funded", format(funded, state.cur), `${planned ? Math.round((funded / planned) * 100) : 0}% of the plan`, "pos")}
        ${kpi("Gap", format(planned - funded, state.cur), "Still to save", "neg")}
      </section>
      <section class="grid-cards">${goals.map((g) => h`
        <article class="card">
          <header class="row-between"><h2>${g.name}</h2><span class="pill ${g.done ? "ok" : "acc"}">${g.done ? "Funded" : `${Math.round(g.pct * 100)}%`}</span></header>
          <p class="big">${format(g.saved, g.currency)} <small>of ${format(g.target, g.currency)}</small></p>
          ${bar(g.pct, g.done ? "ok" : "acc")}
          <p class="muted">Target date ${shortDate(g.due)}${g.done ? "" : ` · save ${format(g.perMonth, g.currency)} a month`}</p>
          <form class="inline-form" data-form="goal" data-id="${g.id}">
            <label>Saved so far (${g.currency})<input name="saved" type="number" min="0" step="0.01" value="${g.saved}" inputmode="decimal"></label>
            <button class="btn" type="submit">Update</button>
            <button class="btn btn-ghost" type="button" data-act="del-goal" data-id="${g.id}" aria-label="Remove ${g.name}">Remove</button>
          </form>
        </article>`)}
      </section>
      <form class="card form-grid" data-form="new-goal">
        <h2 class="span2">Plan a project</h2>
        <label class="span2">Name<input name="name" required maxlength="60"></label>
        <label>Target amount<input name="target" type="number" min="1" step="0.01" required inputmode="decimal"></label>
        <label>Currency<select name="currency">${CURRENCIES.map((c) => h`<option${raw(c === state.cur ? " selected" : "")}>${c}</option>`)}</select></label>
        <label>Saved so far<input name="saved" type="number" min="0" step="0.01" value="0" inputmode="decimal"></label>
        <label>Target date<input name="due" type="date" required></label>
        <div class="span2 form-actions"><button class="btn btn-primary" type="submit">Add project</button></div>
      </form>`;
  },

  projects() {
    const gh = state.gh;
    const q = state.ghQuery.trim().toLowerCase();
    const repos = (gh?.repos || []).filter((r) => !q || `${r.name} ${r.description || ""} ${r.language || ""}`.toLowerCase().includes(q));
    const known = new Set((state.snapshotGh?.repos || []).map((r) => r.name));
    return h`
      <div class="card gh-bar">
        <p class="gh-status" role="status">${ghStatusText()}</p>
        <div class="gh-tools">
          <label class="grow"><span class="sr-only">Filter projects</span><input type="search" id="gh-q" value="${state.ghQuery}" placeholder="Filter projects"></label>
          <button class="btn" data-act="gh-refresh"${raw(state.ghLoading ? " disabled" : "")}>${state.ghLoading ? "Refreshing…" : "Refresh"}</button>
        </div>
      </div>
      ${!gh && state.ghLoading ? h`<p class="loading">Loading projects from GitHub…</p>` : ""}
      ${gh && !repos.length ? empty(q ? "No project matches." : "No public projects to show yet.") : ""}
      <section class="grid-cards repos">${repos.map((r) => repoCard(r, gh.details?.[r.name] || {}, state.snapshotGh && !known.has(r.name)))}</section>`;
  },

  settings() {
    const f = state.fx;
    return h`
      <section class="card">
        <h2>Show amounts in</h2>
        <div class="seg" role="radiogroup" aria-label="Display currency">${CURRENCIES.map((c) => h`<button type="button" role="radio" aria-checked="${c === state.cur ? "true" : "false"}" class="seg-btn${c === state.cur ? " on" : ""}" data-act="set-cur" data-cur="${c}">${c}</button>`)}</div>
      </section>
      <section class="card">
        <header class="row-between"><h2>Exchange rates</h2><button class="btn" data-act="fx-refresh">Refresh</button></header>
        <p class="muted">${f.asOf ? `Source: ${f.source}. Published ${shortDate(f.asOf)}.` : "Rates are not available right now."} ${f.note || ""} ${fxStatusText(f.status)}</p>
        <div class="table-wrap"><table>
          <thead><tr><th scope="col">Currency</th><th scope="col">1 PLN =</th><th scope="col">= PLN</th></tr></thead>
          <tbody>${CURRENCIES.filter((c) => c !== "PLN").map((c) => h`<tr><th scope="row">${c} <small>${CURRENCY_NAMES[c]}</small></th><td>${f.rates[c] ? f.rates[c].toFixed(c === "RWF" ? 2 : 4) : "—"}</td><td>${f.rates[c] ? (1 / f.rates[c]).toFixed(c === "RWF" ? 5 : 4) : "—"}</td></tr>`)}</tbody>
        </table></div>
      </section>
      <section class="card">
        <h2>Demo data</h2>
        <p class="muted">This site has no accounts and no server database. It ships with sample data, and anything you change stays in this browser's storage.</p>
        <div class="btn-row">
          <button class="btn" data-act="export">Download my demo data (JSON)</button>
          <button class="btn btn-danger" data-act="reset">Reset to sample data</button>
        </div>
      </section>`;
  },

  more() {
    return h`<nav class="card more-list" aria-label="More pages">${PAGES.filter((p) => !p.tab).map((p) => h`<a href="#/${p.id}" class="more-item">${icon(p.icon)}<span>${p.label}</span><span aria-hidden="true" class="chev">›</span></a>`)}</nav>`;
  },
};

function fxStatusText(s) {
  return { live: "Live.", "live-partial": "Live (partial).", cached: "Cached in this browser.", stale: "Offline: showing the last rates this browser saw.", snapshot: "Offline: showing the rates saved with this site.", unavailable: "", loading: "Loading…" }[s] || "";
}

function ghStatusText() {
  const gh = state.gh;
  if (!gh) return state.ghLoading ? "Contacting GitHub…" : "GitHub data not loaded yet.";
  const when = gh.listFetchedAt ? ago(gh.listFetchedAt) : "unknown";
  const reset = gh.limited?.resetAt ? new Date(gh.limited.resetAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : null;
  const n = `${gh.repos.length} public projects`;
  switch (gh.status) {
    case "live": return `${n} · live from GitHub, updated ${when}.`;
    case "partial": return `${n} · updated ${when}. GitHub's hourly limit was reached, so some details come from the saved copy${reset ? `; more after ${reset}` : ""}.`;
    case "cached": return `${n} · from this browser's cache, updated ${when}.`;
    case "limited": return `${n} · GitHub's hourly limit for this network is used up, showing data from ${when}${reset ? `; live again after ${reset}` : ""}.`;
    case "offline": return `${n} · GitHub could not be reached, showing data from ${when}.`;
    default: return "GitHub could not be reached and no saved copy is available.";
  }
}

function ghSummary() {
  const gh = state.gh;
  if (!gh) return h`<p class="loading">Loading…</p>`;
  const repos = gh.repos.slice(0, 6);
  if (!repos.length) return empty("No public projects to show.");
  return h`<ul class="mini gh-mini">${repos.map((r) => {
    const d = gh.details?.[r.name] || {};
    const ci = ciLabel(d.ci);
    return h`<li><span><a href="${r.html_url}" rel="noopener" target="_blank">${r.name}</a><small>pushed ${ago(r.pushed_at)}</small></span><span class="pill ${ci.tone}">${ci.text}</span></li>`;
  })}</ul>`;
}

// Author as plain text only: no profile link and no picture. Bots (and any stored bot login) read "automation".
function authorText(author) {
  if (!author) return "";
  return `${displayAuthor({ login: author })} · `;
}

function repoCard(r, d, isNew) {
  const ci = ciLabel(d.ci);
  const home = safeUrl(r.homepage);
  const pulls = d.pulls || [];
  const issues = d.issues || [];
  const commits = (d.commits || []).slice(0, 3);
  return h`<article class="card repo">
    <header class="repo-head">
      <h2><a href="${r.html_url}" rel="noopener" target="_blank">${r.name}</a></h2>
      <div class="repo-tags">${isNew ? h`<span class="pill acc">New</span>` : ""}${r.archived ? h`<span class="pill muted">Archived</span>` : ""}${r.fork ? h`<span class="pill muted">Fork</span>` : ""}${d.ci ? h`<a class="pill ${ci.tone}" href="${d.ci.html_url}" rel="noopener" target="_blank" aria-label="CI: ${ci.text}, ${d.ci.name}">${ci.text}</a>` : h`<span class="pill muted">${ci.text}</span>`}</div>
    </header>
    ${r.description ? h`<p class="muted">${r.description}</p>` : ""}
    <p class="repo-meta">${r.language || "—"} · pushed ${ago(r.pushed_at)} · ${pulls.length} open PR${pulls.length === 1 ? "" : "s"} · ${issues.length} open issue${issues.length === 1 ? "" : "s"}</p>
    ${home ? h`<a class="btn btn-small" href="${home}" rel="noopener" target="_blank">Open website</a>` : ""}
    ${commits.length ? h`<h3>Latest commits</h3><ul class="commits">${commits.map((c) => h`<li><a href="${c.html_url}" rel="noopener" target="_blank"><code>${c.sha}</code> ${c.message}</a><small>${authorText(c.author)}${ago(c.date)}</small></li>`)}</ul>` : d.error ? h`<p class="muted">Details unavailable (${d.error}).</p>` : !d.fetchedAt ? h`<p class="muted">Details load when GitHub allows.</p>` : ""}
    ${pulls.length ? h`<details><summary>Open pull requests (${pulls.length})</summary><ul class="commits">${pulls.slice(0, 8).map((p) => h`<li><a href="${p.html_url}" rel="noopener" target="_blank">#${p.number} ${p.title}</a><small>${authorText(p.author)}${p.draft ? "draft" : ago(p.created_at)}</small></li>`)}</ul></details>` : ""}
    ${issues.length ? h`<details><summary>Open issues (${issues.length})</summary><ul class="commits">${issues.slice(0, 8).map((p) => h`<li><a href="${p.html_url}" rel="noopener" target="_blank">#${p.number} ${p.title}</a><small>${authorText(p.author)}${ago(p.created_at)}</small></li>`)}</ul></details>` : ""}
  </article>`;
}

// ---------- data loading ----------
async function getSnapshot(path) {
  try {
    const r = await fetch(path, { cache: "no-cache" });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}

async function ensureFx(force = false) {
  if (!state.snapshotFx) state.snapshotFx = await getSnapshot("data/fx.json");
  state.fx = await loadRates({ snapshot: state.snapshotFx, force });
  render();
}

let ghPromise = null;
function ensureProjects(force = false) {
  if (ghPromise || (state.gh && !force)) return;
  state.ghLoading = true;
  ghPromise = (async () => {
    if (!state.snapshotGh) state.snapshotGh = await getSnapshot("data/projects.json");
    state.gh = await loadProjects({ snapshot: state.snapshotGh, force });
  })().finally(() => {
    state.ghLoading = false;
    ghPromise = null;
    const { id } = route();
    if (id === "projects" || id === "dashboard") render();
  });
  if (route().id === "projects") {
    const btn = document.querySelector('[data-act="gh-refresh"]');
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Refreshing…";
    }
  }
}

// ---------- events ----------
function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

document.addEventListener("submit", (e) => {
  const form = e.target;
  const fd = new FormData(form);
  const d = state.data;
  if (form.id === "tx-form") {
    e.preventDefault();
    const amount = num(fd.get("amount"));
    if (!amount || amount <= 0) return;
    d.transactions.unshift({ id: nextId("t"), date: String(fd.get("date")), type: String(fd.get("type")), category: String(fd.get("category")), label: String(fd.get("label")).trim().slice(0, 80), amount, currency: String(fd.get("currency")), account: String(fd.get("account")) });
    d.transactions.sort((a, b) => b.date.localeCompare(a.date));
    persist();
    location.hash = "#/money";
    render();
    return;
  }
  const kind = form.dataset.form;
  if (!kind) return;
  e.preventDefault();
  const id = form.dataset.id;
  if (kind === "budget") {
    const b = d.budgets.find((x) => x.id === id);
    const v = num(fd.get("limit"));
    if (b && v != null && v >= 0) b.limit = v;
  } else if (kind === "new-budget") {
    const v = num(fd.get("limit"));
    if (v) d.budgets.push({ id: nextId("b"), category: String(fd.get("category")), limit: v, currency: String(fd.get("currency")) });
  } else if (kind === "new-sub") {
    const v = num(fd.get("amount"));
    if (v) d.subscriptions.push({ id: nextId("s"), name: String(fd.get("name")).trim().slice(0, 60), amount: v, currency: String(fd.get("currency")), cycle: String(fd.get("cycle")), day: Math.min(28, Math.max(1, num(fd.get("day")) || 1)), month: today().getUTCMonth() + 1 });
  } else if (kind === "goal") {
    const g = d.goals.find((x) => x.id === id);
    const v = num(fd.get("saved"));
    if (g && v != null && v >= 0) g.saved = v;
  } else if (kind === "new-goal") {
    const t = num(fd.get("target"));
    if (t) d.goals.push({ id: nextId("g"), name: String(fd.get("name")).trim().slice(0, 60), target: t, saved: Math.max(0, num(fd.get("saved")) || 0), currency: String(fd.get("currency")), due: String(fd.get("due")) });
  }
  persist();
  render();
});

document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-act]");
  if (!el) return;
  const act = el.dataset.act;
  const d = state.data;
  const drop = (key) => {
    d[key] = d[key].filter((x) => x.id !== el.dataset.id);
    persist();
    render();
  };
  if (act === "del-tx") drop("transactions");
  else if (act === "del-budget") drop("budgets");
  else if (act === "del-sub") drop("subscriptions");
  else if (act === "del-goal") drop("goals");
  else if (act === "set-cur") setCurrency(el.dataset.cur);
  else if (act === "fx-refresh") ensureFx(true);
  else if (act === "gh-refresh") ensureProjects(true);
  else if (act === "reset") {
    if (confirm("Reset everything to the original sample data?")) {
      state.data = reset();
      render();
    }
  } else if (act === "export") {
    const blob = new Blob([JSON.stringify(state.data, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "our-money-hub-demo-data.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
});

document.addEventListener("input", (e) => {
  const t = e.target;
  if (t.id === "gh-q") {
    state.ghQuery = t.value;
    const pos = t.selectionStart;
    render();
    const n = document.getElementById("gh-q");
    n.focus();
    n.setSelectionRange(pos, pos);
  } else if (t.dataset.filter === "q") {
    state.filter.q = t.value;
    const pos = t.selectionStart;
    render();
    const n = document.querySelector('[data-filter="q"]');
    n.focus();
    n.setSelectionRange(pos, pos);
  }
});

document.addEventListener("change", (e) => {
  const t = e.target;
  if (t.id === "currency") setCurrency(t.value);
  else if (t.dataset.actChange === "month") {
    state.month = t.value;
    render();
  }
  else if (t.dataset.filter && t.dataset.filter !== "q") {
    state.filter[t.dataset.filter] = t.value;
    render();
  }
});

function setCurrency(c) {
  if (!CURRENCIES.includes(c)) return;
  state.cur = c;
  try {
    localStorage.setItem(PREF_KEY, JSON.stringify({ cur: c }));
  } catch {
    /* ignore */
  }
  renderCurrency();
  render();
}

window.addEventListener("hashchange", () => {
  render();
  document.getElementById("main").focus({ preventScroll: true });
  window.scrollTo(0, 0);
});

renderCurrency();
render();
ensureFx();
