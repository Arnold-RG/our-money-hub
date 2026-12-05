// Everything stays in this browser (localStorage). No server, no account, no tracking.
import { isCurrency } from "./money";
import { monthKey } from "./dates";
import { newId } from "./id";
import type { Split, Thresholds, Account, Book, Budget, Currency, Entry, EntryType, Goal, RecurringRule, Subscription } from "./types";

export const STORE_KEY = "omh-v2";
/** Keys written by the previous version of the app. They are read, never deleted. */
export const LEGACY_KEY = "omh-demo-data-v1";
export const LEGACY_PREFS_KEY = "omh-prefs-v1";
/** Untouched copy of the previous version's data, written once before migrating. */
export const LEGACY_BACKUP_KEY = "omh-legacy-backup-v1";

interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

export const DEFAULT_THRESHOLDS: Thresholds = {
  budgetWarn: 75,
  budgetAlert: 90,
  paceMargin: 10,
  spendWarn: 80,
  housing: 30,
  subscriptions: 10,
  food: 15,
  transport: 10,
  savingsMin: 20,
};

export const DEFAULT_SPLIT: Split = { needs: 50, wants: 30, savings: 20 };

export function cleanSplit(raw: any): Split {
  const n = Math.round(num(raw?.needs)), w = Math.round(num(raw?.wants)), s = Math.round(num(raw?.savings));
  if ([n, w, s].every((v) => Number.isFinite(v) && v >= 0) && n + w + s === 100) return { needs: n, wants: w, savings: s };
  return { ...DEFAULT_SPLIT };
}

export function cleanThresholds(raw: any): Thresholds {
  const t: Thresholds = { ...DEFAULT_THRESHOLDS };
  if (raw && typeof raw === "object") {
    for (const k of Object.keys(t) as (keyof Thresholds)[]) {
      const v = Math.round(num(raw[k]));
      if (Number.isFinite(v) && v >= 0 && v <= 200) t[k] = v;
    }
  }
  if (t.budgetAlert < t.budgetWarn) t.budgetAlert = t.budgetWarn;
  return t;
}

export function emptyBook(nowIso = new Date().toISOString()): Book {
  return {
    version: 2,
    entries: [],
    recurring: [],
    budgets: [],
    subscriptions: [],
    goals: [],
    accounts: [],
    settings: { displayCurrency: "PLN", payday: 10, dismissedHints: [], thresholds: { ...DEFAULT_THRESHOLDS }, notify: false, split: { ...DEFAULT_SPLIT } },
    meta: { createdAt: nowIso, updatedAt: nowIso },
  };
}

const TYPES: EntryType[] = ["income", "expense", "saving"];
const str = (v: unknown, max = 80) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const num = (v: unknown) => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v.replace(",", ".")) : NaN;
  return Number.isFinite(n) ? n : NaN;
};
const cur = (v: unknown, fallback: Currency = "PLN"): Currency => (isCurrency(v) ? v : fallback);
const isoOk = (v: unknown) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const id = (v: unknown, p: string) => (typeof v === "string" && v ? v.slice(0, 64) : newId(p));

function cleanEntry(raw: any): Entry | null {
  if (!raw || typeof raw !== "object") return null;
  let amount = num(raw.amount);
  let type: EntryType = TYPES.includes(raw.type) ? raw.type : amount < 0 ? "expense" : "income";
  if (!Number.isFinite(amount) || amount === 0) return null;
  amount = Math.abs(amount);
  const date = isoOk(raw.date) ? raw.date : typeof raw.date === "string" && isoOk(raw.date.slice(0, 10)) ? raw.date.slice(0, 10) : null;
  if (!date) return null;
  const e: Entry = {
    id: id(raw.id, "e"),
    date,
    type,
    category: str(raw.category, 40) || "Other",
    label: str(raw.label, 80) || str(raw.category, 40) || "Entry",
    amount,
    currency: cur(raw.currency),
  };
  const account = str(raw.account, 40);
  if (account) e.account = account;
  const note = str(raw.note, 240);
  if (note) e.note = note;
  if (typeof raw.recurringId === "string") e.recurringId = raw.recurringId;
  return e;
}

function cleanSub(raw: any): Subscription | null {
  const amount = num(raw?.amount);
  const name = str(raw?.name, 60);
  if (!name || !Number.isFinite(amount) || amount <= 0) return null;
  const s: Subscription = {
    id: id(raw.id, "s"),
    name,
    amount,
    currency: cur(raw.currency),
    cycle: raw.cycle === "yearly" ? "yearly" : "monthly",
    day: Math.min(31, Math.max(1, Math.round(num(raw.day)) || 1)),
  };
  const month = Math.round(num(raw.month));
  if (s.cycle === "yearly" && month >= 1 && month <= 12) s.month = month;
  const category = str(raw.category, 40);
  if (category) s.category = category;
  return s;
}

function cleanBudget(raw: any): Budget | null {
  const limit = num(raw?.limit);
  const category = str(raw?.category, 40);
  if (!category || !Number.isFinite(limit) || limit <= 0) return null;
  return { id: id(raw.id, "b"), category, limit, currency: cur(raw.currency) };
}

function cleanGoal(raw: any): Goal | null {
  const target = num(raw?.target);
  const name = str(raw?.name, 60);
  if (!name || !Number.isFinite(target) || target <= 0) return null;
  const saved = num(raw.saved);
  const g: Goal = { id: id(raw.id, "g"), name, target, saved: Number.isFinite(saved) && saved > 0 ? saved : 0, currency: cur(raw.currency) };
  if (isoOk(raw.due)) g.due = raw.due;
  return g;
}

function cleanAccount(raw: any): Account | null {
  const name = str(raw?.name, 40);
  if (!name) return null;
  const a: Account = { id: id(raw.id, "a"), name };
  const kind = str(raw.kind, 30);
  if (kind) a.kind = kind;
  const bal = num(raw.balance);
  if (Number.isFinite(bal)) a.balance = bal;
  if (isCurrency(raw.currency)) a.currency = raw.currency;
  return a;
}

function cleanRule(raw: any): RecurringRule | null {
  const amount = num(raw?.amount);
  const label = str(raw?.label, 80);
  if (!label || !Number.isFinite(amount) || amount <= 0) return null;
  const r: RecurringRule = {
    id: id(raw.id, "r"),
    label,
    type: TYPES.includes(raw.type) ? raw.type : "expense",
    category: str(raw.category, 40) || "Other",
    amount,
    currency: cur(raw.currency),
    day: Math.min(31, Math.max(1, Math.round(num(raw.day)) || 1)),
    active: raw.active !== false,
  };
  if (typeof raw.lastPosted === "string" && /^\d{4}-\d{2}$/.test(raw.lastPosted)) r.lastPosted = raw.lastPosted;
  const account = str(raw.account, 40);
  if (account) r.account = account;
  return r;
}

const list = <T,>(v: unknown, f: (x: any) => T | null): T[] => (Array.isArray(v) ? v.map(f).filter((x): x is T => x !== null) : []);

/** Validates any object that claims to be a v2 book (from storage or an imported backup). */
export function normalizeBook(raw: any): Book | null {
  if (!raw || typeof raw !== "object" || raw.version !== 2 || !Array.isArray(raw.entries)) return null;
  const base = emptyBook();
  const s = raw.settings ?? {};
  return {
    version: 2,
    entries: list(raw.entries, cleanEntry),
    recurring: list(raw.recurring, cleanRule),
    budgets: list(raw.budgets, cleanBudget),
    subscriptions: list(raw.subscriptions, cleanSub),
    goals: list(raw.goals, cleanGoal),
    accounts: list(raw.accounts, cleanAccount),
    settings: {
      displayCurrency: cur(s.displayCurrency),
      payday: Math.min(31, Math.max(1, Math.round(num(s.payday)) || 10)),
      dismissedHints: Array.isArray(s.dismissedHints) ? s.dismissedHints.filter((x: unknown) => typeof x === "string").slice(0, 200) : [],
      thresholds: cleanThresholds(s.thresholds),
      notify: s.notify === true,
      split: cleanSplit(s.split),
    },
    meta: { ...base.meta, ...(raw.meta && typeof raw.meta === "object" ? raw.meta : {}) },
  };
}

/**
 * One-off corrections applied while moving data from the previous version (requested on 5 Dec 2026).
 * Entries are matched by a fingerprint so personal figures are not written out in the source.
 */
export interface Correction {
  fp: string; // fingerprint() of the entry as it was logged
  addAmount: number; // amount to add to the logged amount
  day: number; // day of the same month the entry should be on
}
export const CORRECTIONS: Correction[] = [{ fp: "6a3b9598", addAmount: 60, day: 10 }];

export function fingerprint(e: Pick<Entry, "type" | "category" | "amount" | "date" | "currency">): string {
  let h = 0x811c9dc5;
  for (const ch of `${e.type}|${e.category}|${e.amount}|${e.date}|${e.currency}`) {
    h ^= ch.codePointAt(0)!;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

export function applyCorrections(entries: Entry[], list: Correction[] = CORRECTIONS, notes: string[] = []): Entry[] {
  return entries.map((e) => {
    const c = list.find((x) => x.fp === fingerprint(e));
    if (!c) return e;
    const fixed = { ...e, amount: Math.round((e.amount + c.addAmount) * 100) / 100, date: `${e.date.slice(0, 8)}${String(c.day).padStart(2, "0")}` };
    notes.push(`${e.label} corrected from ${e.amount.toLocaleString("en-GB")} ${e.currency} on ${e.date} to ${fixed.amount.toLocaleString("en-GB")} ${e.currency} on ${fixed.date}.`);
    return fixed;
  });
}

/** Converts the previous app's data (omh-demo-data-v1) into a v2 book. Pure: never touches storage. */
export function migrateLegacy(raw: any, prefs: any, _todayIso?: string, corrections: Correction[] = CORRECTIONS): Book {
  const book = emptyBook();
  const notes: string[] = [];
  book.entries = list(raw?.transactions, cleanEntry);
  book.subscriptions = list(raw?.subscriptions, cleanSub);
  book.budgets = list(raw?.budgets, cleanBudget);
  book.goals = list(raw?.goals, cleanGoal);
  book.accounts = list(raw?.accounts, cleanAccount);
  if (isCurrency(prefs?.cur)) book.settings.displayCurrency = prefs.cur;
  else if (isCurrency(raw?.currency)) book.settings.displayCurrency = raw.currency;

  book.entries = applyCorrections(book.entries, corrections, notes);

  // Turn the salary into a monthly rule on the 10th so it is added automatically each payday.
  const salary = [...book.entries]
    .filter((e) => e.type === "income" && (e.category === "Salary" || /pay ?check|salary/i.test(e.label)))
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  if (salary) {
    const rule: RecurringRule = {
      id: newId("r"),
      label: salary.label,
      type: "income",
      category: salary.category,
      amount: salary.amount,
      currency: salary.currency,
      day: Number(salary.date.slice(8, 10)),
      account: salary.account,
      active: true,
      lastPosted: monthKey(salary.date),
    };
    book.recurring.push(rule);
    salary.recurringId = rule.id;
    book.settings.payday = rule.day;
    notes.push(`${salary.label} set to repeat every month on day ${rule.day}.`);
  }
  book.entries.sort((a, b) => b.date.localeCompare(a.date));
  const now = new Date().toISOString();
  book.meta = { createdAt: typeof raw?.createdAt === "string" ? raw.createdAt : now, updatedAt: now, migratedFrom: LEGACY_KEY, migratedAt: now, migrationNotes: notes };
  return book;
}

export interface LoadResult {
  book: Book | null; // null = brand-new visitor, nothing stored yet
  migrated: boolean;
  notes: string[];
}

export function loadBook(storage: KV, todayIso: string): LoadResult {
  try {
    const cur2 = storage.getItem(STORE_KEY);
    if (cur2) {
      const b = normalizeBook(JSON.parse(cur2));
      if (b) return { book: b, migrated: false, notes: [] };
    }
  } catch {
    /* fall through to legacy */
  }
  let legacyRaw: string | null = null;
  try {
    legacyRaw = storage.getItem(LEGACY_KEY);
  } catch {
    legacyRaw = null;
  }
  if (legacyRaw) {
    try {
      const legacy = JSON.parse(legacyRaw);
      if (legacy && Array.isArray(legacy.transactions)) {
        // Back up the raw previous data first, once, and never delete the original key.
        if (!storage.getItem(LEGACY_BACKUP_KEY)) {
          storage.setItem(LEGACY_BACKUP_KEY, JSON.stringify({ savedAt: new Date().toISOString(), key: LEGACY_KEY, raw: legacyRaw, prefs: storage.getItem(LEGACY_PREFS_KEY) }));
        }
        let prefs = null;
        try {
          prefs = JSON.parse(storage.getItem(LEGACY_PREFS_KEY) || "null");
        } catch {
          prefs = null;
        }
        const book = migrateLegacy(legacy, prefs, todayIso);
        saveBook(storage, book);
        return { book, migrated: true, notes: book.meta.migrationNotes ?? [] };
      }
    } catch {
      /* unreadable legacy data is left exactly where it is */
    }
  }
  return { book: null, migrated: false, notes: [] };
}

export function saveBook(storage: KV, book: Book): boolean {
  try {
    storage.setItem(STORE_KEY, JSON.stringify({ ...book, meta: { ...book.meta, updatedAt: new Date().toISOString() } }));
    return true;
  } catch {
    return false;
  }
}

export function exportJson(book: Book): string {
  return JSON.stringify({ app: "Our Money Hub", exportedAt: new Date().toISOString(), ...book }, null, 2);
}

/** Accepts a v2 backup, or the previous app's data, and returns a clean book. */
export function importJson(text: string, todayIso: string): Book {
  const raw = JSON.parse(text);
  const v2 = normalizeBook(raw);
  if (v2) return v2;
  if (raw && Array.isArray(raw.transactions)) return migrateLegacy(raw, null, todayIso);
  if (raw && typeof raw.raw === "string") return migrateLegacy(JSON.parse(raw.raw), null, todayIso);
  throw new Error("This file is not an Our Money Hub backup.");
}
