import { addMonths, dateInMonth, monthKey } from "./dates";
import { newId } from "./id";
import type { Book, Entry } from "./types";

/**
 * Posts entries for active recurring rules whose day has come, one per month,
 * never twice for the same month. Returns the new book and how many entries were added.
 */
export function postRecurring(book: Book, todayIso: string): { book: Book; added: Entry[] } {
  const added: Entry[] = [];
  const nowKey = monthKey(todayIso);
  const recurring = book.recurring.map((r) => {
    if (!r.active) return r;
    let last = r.lastPosted ?? addMonths(nowKey, -1);
    let guard = 0;
    while (last < nowKey && guard++ < 24) {
      const next = addMonths(last, 1);
      const date = dateInMonth(next, r.day);
      if (date > todayIso) break;
      const exists = book.entries.some((e) => e.recurringId === r.id && monthKey(e.date) === next);
      if (!exists) {
        added.push({ id: newId("e"), date, type: r.type, category: r.category, label: r.label, amount: r.amount, currency: r.currency, account: r.account, recurringId: r.id });
      }
      last = next;
    }
    return last === r.lastPosted ? r : { ...r, lastPosted: last };
  });
  if (!added.length && recurring.every((r, i) => r === book.recurring[i])) return { book, added };
  return { book: { ...book, recurring, entries: [...added, ...book.entries] }, added };
}
