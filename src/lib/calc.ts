import { addMonths, monthKey } from "./dates";
import { convert, type Rates } from "./money";
import type { Book, Currency, Entry, Subscription } from "./types";

export interface MonthTotals {
  income: number;
  spent: number;
  saved: number;
  left: number;
  savingsRate: number | null; // 0..1
  count: number;
}

export function inMonth(entries: Entry[], key: string): Entry[] {
  return entries.filter((e) => monthKey(e.date) === key);
}

export function totals(entries: Entry[], to: Currency, rates: Rates): MonthTotals {
  let income = 0, spent = 0, saved = 0;
  for (const e of entries) {
    const v = convert(e.amount, e.currency, to, rates);
    if (e.type === "income") income += v;
    else if (e.type === "expense") spent += v;
    else saved += v;
  }
  return { income, spent, saved, left: income - spent - saved, savingsRate: income > 0 ? saved / income : null, count: entries.length };
}

export function cashFlow(book: Book, endKey: string, months: number, to: Currency, rates: Rates) {
  const out: { key: string; income: number; spent: number; saved: number }[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const key = addMonths(endKey, -i);
    const t = totals(inMonth(book.entries, key), to, rates);
    out.push({ key, income: t.income, spent: t.spent, saved: t.saved });
  }
  return out;
}

export function byCategory(entries: Entry[], type: Entry["type"], to: Currency, rates: Rates) {
  const m = new Map<string, number>();
  for (const e of entries) if (e.type === type) m.set(e.category, (m.get(e.category) ?? 0) + convert(e.amount, e.currency, to, rates));
  return [...m.entries()].map(([category, total]) => ({ category, total })).sort((a, b) => b.total - a.total);
}

export function budgetProgress(book: Book, key: string, rates: Rates) {
  const entries = inMonth(book.entries, key).filter((e) => e.type === "expense");
  return book.budgets.map((b) => {
    const used = entries.filter((e) => e.category === b.category).reduce((s, e) => s + convert(e.amount, e.currency, b.currency, rates), 0);
    return { budget: b, used, ratio: b.limit > 0 ? used / b.limit : 0 };
  });
}

export function monthlyCost(s: Subscription): number {
  return s.cycle === "yearly" ? s.amount / 12 : s.amount;
}

export function subscriptionTotals(subs: Subscription[], to: Currency, rates: Rates) {
  const month = subs.reduce((t, s) => t + convert(monthlyCost(s), s.currency, to, rates), 0);
  return { month, year: month * 12 };
}

export function nextCharge(s: Subscription, todayIso: string): string {
  const [y, m, d] = todayIso.split("-").map(Number);
  const clamp = (yy: number, mm: number) => Math.min(s.day, new Date(yy, mm + 1, 0).getDate());
  if (s.cycle === "monthly") {
    let yy = y, mm = m - 1;
    if (clamp(yy, mm) < d) { mm += 1; if (mm > 11) { mm = 0; yy += 1; } }
    return `${yy}-${String(mm + 1).padStart(2, "0")}-${String(clamp(yy, mm)).padStart(2, "0")}`;
  }
  const mm = (s.month ?? 1) - 1;
  let yy = y;
  const candidate = `${yy}-${String(mm + 1).padStart(2, "0")}-${String(clamp(yy, mm)).padStart(2, "0")}`;
  if (candidate < todayIso) yy += 1;
  return `${yy}-${String(mm + 1).padStart(2, "0")}-${String(clamp(yy, mm)).padStart(2, "0")}`;
}

export function monthsWithData(book: Book, todayKey: string): string[] {
  const set = new Set(book.entries.map((e) => monthKey(e.date)));
  set.add(todayKey);
  return [...set].sort().reverse();
}
