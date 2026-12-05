// Gentle hints about subscriptions and the ledger. They only ever suggest; nothing is changed automatically.
import { inMonth } from "./calc";
import { CATEGORIES } from "./categories";
import type { Book, Entry, Subscription } from "./types";

export interface Hint {
  id: string;
  kind: "double" | "missing";
  title: string;
  body: string;
  subscription: Subscription;
  entry?: Entry;
}

const STOP = new Set(["bill", "bills", "the", "and", "plan", "monthly", "payment", "fee", "my"]);
function words(s: string): string[] {
  return s.toLowerCase().split(/[^a-ząćęłńóśźż0-9]+/i).filter((w) => w.length > 2 && !STOP.has(w));
}
function sameThing(a: string, b: string): boolean {
  const wa = words(a), wb = words(b);
  return wa.some((x) => wb.some((y) => x === y || (x.length > 4 && y.length > 4 && (x.startsWith(y.slice(0, 5)) || y.startsWith(x.slice(0, 5))))));
}

/**
 * Finds which subscriptions add up to a lump "Subscriptions" ledger entry (same currency, within 0.5).
 * When several sets fit, it prefers ones without subscriptions that already have their own ledger entry
 * or that look like another spending category (e.g. "Transportation" looks like Transport).
 */
export function coveringSet(entry: Entry, subs: Subscription[], others: Entry[] = [], categories: string[] = []): Subscription[] | null {
  const pool = subs.filter((s) => s.cycle === "monthly" && s.currency === entry.currency).slice(0, 16);
  const penalty = pool.map((s) => {
    let p = 0;
    if (others.some((e) => e.id !== entry.id && sameThing(s.name, `${e.label} ${e.category}`))) p += 10;
    if (categories.some((c) => c !== entry.category && !/subscri/i.test(c) && sameThing(s.name, c))) p += 1;
    return p;
  });
  const n = pool.length;
  let best: { pick: Subscription[]; pen: number } | null = null;
  for (let mask = 1; mask < 1 << n; mask++) {
    let sum = 0, pen = 0;
    const pick: Subscription[] = [];
    for (let i = 0; i < n; i++) if (mask & (1 << i)) { sum += pool[i].amount; pen += penalty[i]; pick.push(pool[i]); }
    if (Math.abs(sum - entry.amount) >= 0.5) continue;
    if (!best || pen < best.pen || (pen === best.pen && pick.length > best.pick.length)) best = { pick, pen };
  }
  return best ? best.pick : null;
}

/** Subscription id -> the lump ledger entry that seems to include it. */
export function coverage(book: Book, monthKey: string): Map<string, Entry> {
  const expenses = inMonth(book.entries, monthKey).filter((e) => e.type === "expense");
  const cats = [...new Set([...CATEGORIES.expense, ...expenses.map((e) => e.category)])];
  const covered = new Map<string, Entry>();
  for (const e of expenses.filter(isLump)) {
    const set = coveringSet(e, book.subscriptions, expenses, cats);
    set?.forEach((s) => covered.set(s.id, e));
  }
  return covered;
}

const isLump = (e: Entry) => /subscri/i.test(e.label) || /subscri/i.test(e.category);

export function subscriptionHints(book: Book, monthKey: string): Hint[] {
  const subs = book.subscriptions;
  const expenses = inMonth(book.entries, monthKey).filter((e) => e.type === "expense");
  const lump = expenses.filter(isLump);
  const covered = coverage(book, monthKey);
  const hints: Hint[] = [];
  for (const s of subs) {
    const own = expenses.find((e) => !lump.includes(e) && sameThing(s.name, `${e.label} ${e.category}`));
    if (own) {
      hints.push({
        id: `double:${s.id}:${own.id}`,
        kind: "double",
        title: `${s.name} is in two places`,
        body: `It's listed here and also logged in Money as "${own.label}". If it's a bill you log yourself each month, you may want to remove it from Subscriptions so it isn't counted twice.`,
        subscription: s,
        entry: own,
      });
    } else if (!covered.has(s.id) && s.cycle === "monthly") {
      hints.push({
        id: `missing:${s.id}:${monthKey}`,
        kind: "missing",
        title: `${s.name} isn't in Money this month`,
        body: `No ledger entry matches it yet, so it isn't counted in what you've spent.`,
        subscription: s,
      });
    }
  }
  return hints.filter((h) => !book.settings.dismissedHints.includes(h.id));
}
