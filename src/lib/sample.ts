// SAMPLE DATA ONLY. Every name and amount here is invented, for people who want to look around first.
import { addMonths, dateInMonth, monthKey } from "./dates";
import { emptyBook } from "./store";
import type { Book, Entry } from "./types";

export function sampleBook(todayIso: string): Book {
  const book = emptyBook();
  const now = monthKey(todayIso);
  let n = 1;
  const entries: Entry[] = [];
  const add = (key: string, day: number, type: Entry["type"], category: string, label: string, amount: number, recurringId?: string) => {
    const date = dateInMonth(key, day);
    if (date > todayIso && key !== now) return;
    entries.push({ id: `x${n++}`, date, type, category, label, amount, currency: "PLN", account: "Main account", ...(recurringId ? { recurringId } : {}) });
  };
  for (let back = 5; back >= 0; back--) {
    const k = addMonths(now, -back);
    const w = [0, 40, -30, 25, -15, 35][back];
    add(k, 1, "expense", "Rent", "Flat rent", 2200);
    add(k, 3, "expense", "Phone & internet", "Mobile and fibre", 89);
    add(k, 4, "expense", "Groceries", "Supermarket", 240 + w);
    add(k, 10, "income", "Salary", "Salary", 7200, "rsample");
    add(k, 11, "saving", "Emergency fund", "Emergency fund top-up", 800);
    add(k, 12, "expense", "Transport", "Monthly transit pass", 110);
    add(k, 15, "expense", "Groceries", "Supermarket", 260 - w);
    add(k, 18, "expense", "Eating out", "Dinner with friends", 140 + w);
    add(k, 20, "saving", "IKE retirement", "Retirement account", 500);
    if (back % 2 === 0) add(k, 22, "income", "Freelance", "Small design job", 900 + w * 4);
    if (back === 2) add(k, 24, "expense", "Health", "Dentist", 250);
  }
  book.entries = entries.sort((a, b) => b.date.localeCompare(a.date));
  book.recurring = [{ id: "rsample", label: "Salary", type: "income", category: "Salary", amount: 7200, currency: "PLN", day: 10, active: true, account: "Main account", lastPosted: now }];
  book.budgets = [
    { id: "b1", category: "Groceries", limit: 700, currency: "PLN" },
    { id: "b2", category: "Eating out", limit: 250, currency: "PLN" },
    { id: "b3", category: "Transport", limit: 150, currency: "PLN" },
  ];
  book.subscriptions = [
    { id: "s1", name: "Music streaming", amount: 24, currency: "PLN", cycle: "monthly", day: 4 },
    { id: "s2", name: "Cloud storage", amount: 9.99, currency: "USD", cycle: "monthly", day: 11 },
    { id: "s3", name: "Domain renewal", amount: 15, currency: "EUR", cycle: "yearly", day: 20, month: 3 },
  ];
  book.goals = [
    { id: "g1", name: "New laptop", target: 6000, saved: 2400, currency: "PLN", due: dateInMonth(addMonths(now, 5), 1) },
    { id: "g2", name: "Summer trip", target: 1500, saved: 600, currency: "EUR", due: dateInMonth(addMonths(now, 7), 15) },
  ];
  book.meta.sample = true;
  return book;
}
