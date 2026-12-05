// Spending insights: how much of the income goes where, how fast the month is being spent,
// and plain-words alerts when something runs high. Read-only: nothing here changes data.
import { budgetProgress, byCategory, inMonth, subscriptionTotals, totals, monthlyCost } from "./calc";
import { addMonths, daysBetween, dateInMonth, monthKey } from "./dates";
import { convert, fmt, type Rates } from "./money";
import type { Book, Currency } from "./types";

export type Level = "good" | "info" | "warn" | "alert";

export interface Insight {
  id: string;
  level: Level;
  title: string;
  body?: string;
}

export interface CategoryShare {
  category: string;
  total: number;
  ofIncome: number | null; // 0..1
  ofSpending: number; // 0..1
}

export interface Cycle {
  start: string;
  end: string; // next payday (exclusive)
  elapsed: number; // 0..1
  daysLeft: number;
}

export interface Meter {
  spendable: number; // income - savings for the month
  spentToDate: number; // expenses dated up to today
  planned: number; // all expenses logged for the month
  used: number | null; // spentToDate / spendable
  plannedUsed: number | null;
  cycle: Cycle;
  level: Level;
}

const GROUPS: Record<"housing" | "food" | "transport", string[]> = {
  housing: ["Rent", "Utilities", "Housing", "Mortgage"],
  food: ["Groceries", "Eating out", "Food"],
  transport: ["Transport", "Fuel", "Car"],
};
const GROUP_NAME = { housing: "Housing", food: "Food", transport: "Transport" } as const;

export const pct = (x: number | null | undefined, digits = 0) =>
  x == null || !Number.isFinite(x) ? "—" : `${(x * 100).toFixed(digits)}%`;

/** Pay cycle that contains `today`: last payday (inclusive) to next payday (exclusive). */
export function payCycle(todayIso: string, payday: number): Cycle {
  const key = monthKey(todayIso);
  const thisPay = dateInMonth(key, payday);
  const start = thisPay <= todayIso ? thisPay : dateInMonth(addMonths(key, -1), payday);
  const end = dateInMonth(addMonths(monthKey(start), 1), payday);
  const len = daysBetween(start, end);
  const gone = daysBetween(start, todayIso);
  return { start, end, elapsed: len > 0 ? Math.min(1, Math.max(0, gone / len)) : 0, daysLeft: daysBetween(todayIso, end) };
}

export function categoryShares(book: Book, key: string, to: Currency, rates: Rates): CategoryShare[] {
  const entries = inMonth(book.entries, key);
  const t = totals(entries, to, rates);
  return byCategory(entries, "expense", to, rates).map((c) => ({
    category: c.category,
    total: c.total,
    ofIncome: t.income > 0 ? c.total / t.income : null,
    ofSpending: t.spent > 0 ? c.total / t.spent : 0,
  }));
}

export function spendingMeter(book: Book, key: string, todayIso: string, to: Currency, rates: Rates): Meter {
  const entries = inMonth(book.entries, key);
  const t = totals(entries, to, rates);
  const spendable = t.income - t.saved;
  const spentToDate = entries.filter((e) => e.type === "expense" && e.date <= todayIso).reduce((s, e) => s + convert(e.amount, e.currency, to, rates), 0);
  const nowKey = monthKey(todayIso);
  let cycle = payCycle(todayIso, book.settings.payday);
  if (key < nowKey) cycle = { ...cycle, elapsed: 1, daysLeft: 0 };
  if (key > nowKey) cycle = { ...cycle, elapsed: 0 };
  const used = spendable > 0 ? spentToDate / spendable : null;
  const plannedUsed = spendable > 0 ? t.spent / spendable : null;
  const th = book.settings.thresholds;
  let level: Level = "good";
  if (spendable <= 0 && t.spent > 0) level = "alert";
  else if (used != null) {
    if (used * 100 >= 100 || (plannedUsed ?? 0) * 100 > 100) level = "alert";
    else if (used * 100 >= th.budgetAlert) level = "alert";
    else if ((used - cycle.elapsed) * 100 > th.paceMargin || used * 100 >= th.budgetWarn) level = "warn";
  }
  return { spendable, spentToDate, planned: t.spent, used, plannedUsed, cycle, level };
}

/** Plain-words insights for a month, most important first. */
export function insights(book: Book, key: string, todayIso: string, to: Currency, rates: Rates): Insight[] {
  const th = book.settings.thresholds;
  const entries = inMonth(book.entries, key);
  const t = totals(entries, to, rates);
  const out: Insight[] = [];
  const money = (v: number) => fmt(v, to, { smart: true });
  if (!entries.length) return out;

  if (t.income <= 0) {
    if (t.spent > 0) out.push({ id: `noincome:${key}`, level: "info", title: "No income logged this month yet", body: "Add your pay to see what share of it each category takes." });
  } else {
    const share = t.spent / t.income;
    out.push({
      id: `spend:${key}`,
      level: share * 100 >= 100 ? "alert" : share * 100 >= th.spendWarn ? "warn" : "good",
      title: `You're spending ${pct(share)} of your income`,
      body: `${money(t.spent)} of ${money(t.income)}${share * 100 >= th.spendWarn ? `, above your ${th.spendWarn}% warning line.` : "."}`,
    });
    const rate = t.saved / t.income;
    out.push({
      id: `save:${key}`,
      level: rate * 100 >= th.savingsMin ? "good" : "warn",
      title: `You're saving ${pct(rate)} of your income`,
      body: rate * 100 >= th.savingsMin ? `${money(t.saved)} put aside. Above your ${th.savingsMin}% target.` : `${money(t.saved)} put aside, under your ${th.savingsMin}% target.`,
    });

    // Guideline shares.
    const cats = byCategory(entries, "expense", to, rates);
    for (const g of ["housing", "food", "transport"] as const) {
      const sum = cats.filter((c) => GROUPS[g].includes(c.category)).reduce((s, c) => s + c.total, 0);
      if (sum <= 0) continue;
      const share = sum / t.income;
      const limit = th[g];
      const over = share * 100 > limit;
      out.push({
        id: `g:${g}:${key}`,
        level: over ? (share * 100 > limit * 1.25 ? "alert" : "warn") : "good",
        title: `${GROUP_NAME[g]} is ${pct(share)} of income`,
        body: over ? `That's above the ${limit}% guideline (${money(sum)}).` : `Within the ${limit}% guideline (${money(sum)}).`,
      });
    }

    // Subscriptions: the list's monthly total against income, and the biggest one.
    if (book.subscriptions.length) {
      const st = subscriptionTotals(book.subscriptions, to, rates).month;
      const share = st / t.income;
      const top = [...book.subscriptions].sort((a, b) => convert(monthlyCost(b), b.currency, to, rates) - convert(monthlyCost(a), a.currency, to, rates))[0];
      const topShare = st > 0 ? convert(monthlyCost(top), top.currency, to, rates) / st : 0;
      out.push({
        id: `subs:${key}`,
        level: share * 100 > th.subscriptions ? "warn" : "info",
        title: `Subscriptions are ${pct(share)} of income; ${top.name} is ${pct(topShare)} of that`,
        body: `${money(st)} a month across ${book.subscriptions.length}.${share * 100 > th.subscriptions ? ` Above the ${th.subscriptions}% guideline.` : ""}`,
      });
    }

    const biggest = cats[0];
    if (biggest && t.spent > 0) {
      out.push({ id: `top:${key}`, level: "info", title: `${biggest.category} is your biggest cost`, body: `${pct(biggest.total / t.income)} of income and ${pct(biggest.total / t.spent)} of everything you spend (${money(biggest.total)}).` });
    }
  }

  // Pace against the pay cycle (only meaningful for the current month).
  if (key === monthKey(todayIso)) {
    const m = spendingMeter(book, key, todayIso, to, rates);
    if (m.used != null) {
      const ahead = (m.used - m.cycle.elapsed) * 100;
      out.push({
        id: `pace:${key}`,
        level: m.level === "alert" ? "alert" : ahead > th.paceMargin ? "warn" : "good",
        title: ahead > th.paceMargin ? `Spending is running ahead of your pay cycle` : `Spending pace is on track`,
        body: `${pct(m.used)} of your spendable money is used with ${pct(m.cycle.elapsed)} of the pay cycle gone.`,
      });
    }
  }

  // Budgets.
  for (const p of budgetProgress(book, key, rates)) {
    const r = p.ratio * 100;
    if (r >= th.budgetWarn) {
      out.push({
        id: `b:${p.budget.id}:${key}`,
        level: r >= th.budgetAlert ? "alert" : "warn",
        title: r >= 100 ? `${p.budget.category} is over budget` : `${p.budget.category} has used ${Math.round(r)}% of its budget`,
        body: `${fmt(convert(p.used, p.budget.currency, to, rates), to, { smart: true })} of ${fmt(convert(p.budget.limit, p.budget.currency, to, rates), to, { smart: true })}.`,
      });
    }
  }

  const rank: Record<Level, number> = { alert: 0, warn: 1, info: 2, good: 3 };
  return out.map((x, i) => ({ x, i })).sort((a, b) => rank[a.x.level] - rank[b.x.level] || a.i - b.i).map((o) => o.x);
}

export function budgetLevel(ratio: number, book: Book): Level {
  const r = ratio * 100;
  const th = book.settings.thresholds;
  return r >= th.budgetAlert ? "alert" : r >= th.budgetWarn ? "warn" : "good";
}
