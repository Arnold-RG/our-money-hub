// Pure finance maths over the demo data.
import { convert, sumIn } from "./money.js";

export function monthKey(dateStr) {
  return dateStr.slice(0, 7);
}

export function monthsBack(today, n) {
  const out = [];
  for (let i = n - 1; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - i, 1));
    out.push(d.toISOString().slice(0, 7));
  }
  return out;
}

export function monthSummary(tx, month, cur, rates) {
  const inMonth = tx.filter((t) => monthKey(t.date) === month);
  const income = sumIn(inMonth.filter((t) => t.type === "income"), cur, rates).total;
  const expenses = sumIn(inMonth.filter((t) => t.type === "expense"), cur, rates).total;
  const savings = sumIn(inMonth.filter((t) => t.type === "saving"), cur, rates).total;
  return { month, income, expenses, savings, pl: income - expenses - savings, net: income - expenses };
}

export function byCategory(tx, month, cur, rates, type = "expense") {
  const map = new Map();
  for (const t of tx) {
    if (t.type !== type || monthKey(t.date) !== month) continue;
    const v = convert(t.amount, t.currency, cur, rates);
    if (v == null) continue;
    map.set(t.category, (map.get(t.category) || 0) + v);
  }
  return [...map.entries()].map(([category, total]) => ({ category, total })).sort((a, b) => b.total - a.total);
}

export function budgetStatus(budget, tx, month, rates) {
  const spent = tx
    .filter((t) => t.type === "expense" && t.category === budget.category && monthKey(t.date) === month)
    .reduce((s, t) => s + (convert(t.amount, t.currency, budget.currency, rates) ?? 0), 0);
  const pct = budget.limit > 0 ? spent / budget.limit : 0;
  return { ...budget, spent, left: budget.limit - spent, pct, tone: pct >= 1 ? "bad" : pct >= 0.8 ? "warn" : "ok" };
}

export function monthlyEquivalent(sub) {
  return sub.cycle === "yearly" ? sub.amount / 12 : sub.amount;
}

export function nextRenewal(sub, today) {
  const y = today.getUTCFullYear();
  const m = today.getUTCMonth();
  const d = today.getUTCDate();
  if (sub.cycle === "yearly") {
    const mon = (sub.month ?? 1) - 1;
    let date = new Date(Date.UTC(y, mon, sub.day));
    if (date < new Date(Date.UTC(y, m, d))) date = new Date(Date.UTC(y + 1, mon, sub.day));
    return date.toISOString().slice(0, 10);
  }
  let date = new Date(Date.UTC(y, m, sub.day));
  if (sub.day < d) date = new Date(Date.UTC(y, m + 1, sub.day));
  return date.toISOString().slice(0, 10);
}

export function goalStatus(goal, today) {
  const gap = Math.max(0, goal.target - goal.saved);
  const due = new Date(goal.due + "T00:00:00Z");
  const months = Math.max(1, (due.getUTCFullYear() - today.getUTCFullYear()) * 12 + (due.getUTCMonth() - today.getUTCMonth()));
  return { ...goal, gap, pct: goal.target ? Math.min(1, goal.saved / goal.target) : 0, perMonth: gap / months, done: gap === 0 };
}

export function netWorth(accounts, cur, rates) {
  return sumIn(accounts.map((a) => ({ amount: a.balance, currency: a.currency })), cur, rates);
}
