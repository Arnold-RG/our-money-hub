import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { loadBook, saveBook } from "./lib/store";
import { postRecurring } from "./lib/recurring";
import { loadRates, readCachedFx, type FxResult } from "./lib/fx";
import { monthKey, today as todayIso } from "./lib/dates";
import type { Book, Currency, Entry, Subscription, Budget, Goal, RecurringRule } from "./lib/types";
import type { Rates } from "./lib/money";

export type SheetState =
  | { kind: "entry"; entry?: Entry; preset?: Partial<Entry> }
  | { kind: "subscription"; item?: Subscription }
  | { kind: "budget"; item?: Budget; preset?: Partial<Budget> }
  | { kind: "goal"; item?: Goal }
  | { kind: "rule"; item?: RecurringRule }
  | { kind: "currency" }
  | null;

interface Toast { id: number; text: string; undo?: Book }

interface Ctx {
  book: Book | null;
  today: string;
  month: string;
  setMonth: (m: string) => void;
  update: (fn: (b: Book) => Book, toast?: string, undoable?: boolean) => void;
  replace: (b: Book, toast?: string) => void;
  cur: Currency;
  rates: Rates;
  fx: FxResult | null;
  refreshFx: () => void;
  sheet: SheetState;
  openSheet: (s: SheetState) => void;
  closeSheet: () => void;
  toasts: Toast[];
  toast: (text: string, undo?: Book) => void;
  dismissToast: (id: number) => void;
  notes: string[];
  saveError: boolean;
}

const C = createContext<Ctx | null>(null);
export const useApp = () => {
  const c = useContext(C);
  if (!c) throw new Error("no app context");
  return c;
};

const storage = typeof window !== "undefined" ? window.localStorage : (undefined as unknown as Storage);

export function AppProvider({ children }: { children: ReactNode }) {
  const [today, setToday] = useState(todayIso());
  const [{ book, notes }, setState] = useState(() => {
    const r = loadBook(storage, todayIso());
    let b = r.book;
    if (b) {
      const p = postRecurring(b, todayIso());
      if (p.added.length) {
        b = p.book;
        saveBook(storage, b);
      }
    }
    return { book: b, notes: r.migrated ? r.notes : [] };
  });
  const [month, setMonth] = useState(monthKey(todayIso()));
  const [sheet, setSheet] = useState<SheetState>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [fx, setFx] = useState<FxResult | null>(() => readCachedFx(storage));
  const [saveError, setSaveError] = useState(false);
  const tid = useRef(1);

  const toast = useCallback((text: string, undo?: Book) => {
    const id = tid.current++;
    setToasts((t) => [...t.slice(-2), { id, text, undo }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), undo ? 6000 : 3200);
  }, []);
  const dismissToast = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  const commit = useCallback((next: Book) => {
    setSaveError(!saveBook(storage, next));
    setState((s) => ({ ...s, book: next }));
  }, []);

  const bookRef = useRef(book);
  bookRef.current = book;
  const update = useCallback((fn: (b: Book) => Book, msg?: string, undoable?: boolean) => {
    const prev = bookRef.current;
    if (!prev) return;
    const next = fn(prev);
    bookRef.current = next;
    commit(next);
    if (msg) toast(msg, undoable ? prev : undefined);
  }, [commit, toast]);

  const replace = useCallback((b: Book, msg?: string) => {
    const p = postRecurring(b, todayIso());
    commit(p.book);
    if (msg) toast(msg);
  }, [commit, toast]);

  const refreshFx = useCallback(async (force = false) => {
    let snapshot: FxResult | null = null;
    try {
      const res = await fetch("/data/fx.json", { cache: "no-cache" });
      if (res.ok) snapshot = await res.json();
    } catch {
      snapshot = null;
    }
    const r = await loadRates({ snapshot, force });
    if (r) setFx(r);
  }, []);

  useEffect(() => {
    refreshFx(false);
  }, [refreshFx]);

  // Keep "today" fresh (the app may stay open across midnight or payday) and post recurring entries.
  useEffect(() => {
    const tick = () => {
      const t = todayIso();
      setToday((old) => (old === t ? old : t));
    };
    const id = setInterval(tick, 60_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  useEffect(() => {
    setState((s) => {
      if (!s.book) return s;
      const p = postRecurring(s.book, today);
      if (!p.added.length && p.book === s.book) return s;
      saveBook(storage, p.book);
      return { ...s, book: p.book };
    });
  }, [today]);

  // Changes made in another tab show up here too.
  useEffect(() => {
    const on = (e: StorageEvent) => {
      if (e.key !== "omh-v2" || !e.newValue) return;
      const r = loadBook(storage, todayIso());
      if (r.book) setState((s) => ({ ...s, book: r.book }));
    };
    window.addEventListener("storage", on);
    return () => window.removeEventListener("storage", on);
  }, []);

  const value = useMemo<Ctx>(() => ({
    book,
    today,
    month,
    setMonth,
    update,
    replace,
    cur: book?.settings.displayCurrency ?? "PLN",
    rates: fx?.rates ?? {},
    fx,
    refreshFx: () => refreshFx(true),
    sheet,
    openSheet: setSheet,
    closeSheet: () => setSheet(null),
    toasts,
    toast,
    dismissToast,
    notes,
    saveError,
  }), [book, today, month, update, replace, fx, refreshFx, sheet, toasts, toast, dismissToast, notes, saveError]);

  return <C.Provider value={value}>{children}</C.Provider>;
}
