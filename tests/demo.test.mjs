import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { buildDemo } from "../site/js/demo-data.js";
import { load, save, reset, STORE_KEY } from "../site/js/store.js";
import { monthSummary, budgetStatus, nextRenewal, goalStatus } from "../site/js/calc.js";
import { h, raw, safeUrl } from "../site/js/html.js";

const today = new Date("2026-12-02T12:00:00Z");
const rates = { RWF: 360, USD: 0.25, EUR: 0.23, GBP: 0.19 };

test("demo data is flagged and has no emails or phone numbers", () => {
  const d = buildDemo(today);
  assert.equal(d.demo, true);
  const text = JSON.stringify(d);
  assert.ok(!/@/.test(text), "no emails");
  assert.ok(!/\+\d{6,}/.test(text), "no phone numbers");
  assert.ok(d.transactions.length > 50);
  assert.ok(d.transactions.every((t) => t.date <= "2026-12-02"));
});

test("the site labels the data as demo data", () => {
  const html = fs.readFileSync(new URL("../site/index.html", import.meta.url), "utf8");
  assert.ok(html.includes("Demo data."));
  assert.ok(!/password|sign in|log in|login/i.test(html));
});

test("no auth anywhere in the site code", () => {
  for (const f of fs.readdirSync(new URL("../site/js/", import.meta.url))) {
    const s = fs.readFileSync(new URL(`../site/js/${f}`, import.meta.url), "utf8");
    assert.ok(!/password|sign-?in|sign-?up|session|Authorization|["'\/]login["'\/]/i.test(s), f);
  }
});

test("month summary and P/L", () => {
  const d = buildDemo(today);
  const m = monthSummary(d.transactions, "2026-11", "PLN", rates);
  assert.ok(m.income >= 7800);
  assert.equal(Math.round(m.pl), Math.round(m.income - m.expenses - m.savings));
});

test("budgets, renewals and goals", () => {
  const d = buildDemo(today);
  const b = budgetStatus(d.budgets[0], d.transactions, "2026-11", rates);
  assert.ok(b.spent > 0);
  assert.equal(nextRenewal({ cycle: "monthly", day: 1 }, today), "2027-01-01");
  assert.equal(nextRenewal({ cycle: "monthly", day: 20 }, today), "2026-12-20");
  const g = goalStatus({ target: 1000, saved: 400, due: "2027-06-01" }, today);
  assert.equal(g.gap, 600);
  assert.equal(g.perMonth, 100);
});

test("store keeps edits in the given storage and can reset", () => {
  const m = new Map();
  const s = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
  const d = load(s, today);
  d.budgets[0].limit = 1;
  save(d, s);
  assert.equal(load(s, today).budgets[0].limit, 1);
  assert.notEqual(reset(s, today).budgets[0].limit, 1);
  assert.ok(!m.has(STORE_KEY));
});

test("templating escapes untrusted text", () => {
  const evil = '<img src=x onerror="alert(1)">';
  assert.ok(!h`<p>${evil}</p>`.s.includes("<img"));
  assert.equal(h`${raw("<b>")}`.s, "<b>");
  assert.equal(safeUrl("javascript:alert(1)"), null);
  assert.equal(safeUrl("https://example.org/"), "https://example.org/");
});
