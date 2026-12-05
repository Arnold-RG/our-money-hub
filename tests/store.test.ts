import { describe, expect, it } from "vitest";
import { legacyFixture, MemStorage } from "./fixtures";
import { LEGACY_BACKUP_KEY, LEGACY_KEY, LEGACY_PREFS_KEY, STORE_KEY, importJson, exportJson, loadBook, saveBook, emptyBook, migrateLegacy, fingerprint, CORRECTIONS } from "../src/lib/store";
import { postRecurring } from "../src/lib/recurring";
import { totals, inMonth, subscriptionTotals } from "../src/lib/calc";
import { subscriptionHints, coverage } from "../src/lib/hints";

const TODAY = "2026-12-05";

function seeded() {
  const s = new MemStorage();
  const raw = JSON.stringify(legacyFixture());
  s.setItem(LEGACY_KEY, raw);
  s.setItem(LEGACY_PREFS_KEY, JSON.stringify({ cur: "PLN" }));
  return { s, raw };
}

describe("migration from the previous app", () => {
  it("backs up the raw old data first and never deletes the old key", () => {
    const { s, raw } = seeded();
    const r = loadBook(s, TODAY);
    expect(r.migrated).toBe(true);
    expect(s.getItem(LEGACY_KEY)).toBe(raw);
    const backup = JSON.parse(s.getItem(LEGACY_BACKUP_KEY)!);
    expect(backup.raw).toBe(raw);
    expect(s.getItem(STORE_KEY)).toBeTruthy();
  });

  it("keeps all 9 entries and all 6 subscriptions", () => {
    const { s } = seeded();
    const b = loadBook(s, TODAY).book!;
    expect(b.entries).toHaveLength(9);
    expect(b.subscriptions).toHaveLength(6);
    expect(b.budgets).toHaveLength(1);
    expect(b.entries.map((e) => e.label)).toContain("House rental");
  });

  it("turns the salary into a monthly rule on its day", () => {
    const { s } = seeded();
    const b = loadBook(s, TODAY).book!;
    const pay = b.entries.find((e) => e.label === "Paycheck")!;
    expect(pay.amount).toBe(5000);
    expect(b.recurring).toHaveLength(1);
    expect(b.recurring[0]).toMatchObject({ amount: 5000, day: 10, type: "income", active: true, lastPosted: "2026-12" });
    expect(pay.recurringId).toBe(b.recurring[0].id);
    expect(b.settings.payday).toBe(10);
  });

  it("applies a fingerprinted one-off correction (wrong amount and day) during migration", () => {
    const raw = legacyFixture();
    const pay = raw.transactions.find((t) => t.label === "Paycheck")!;
    pay.amount = 4950;
    pay.date = "2026-12-05";
    const fp = fingerprint({ type: "income", category: "Salary", amount: 4950, date: "2026-12-05", currency: "PLN" });
    const b = migrateLegacy(raw, null, TODAY, [{ fp, addAmount: 50, day: 10 }]);
    const fixed = b.entries.find((e) => e.label === "Paycheck")!;
    expect(fixed).toMatchObject({ amount: 5000, date: "2026-12-10" });
    expect(b.recurring[0]).toMatchObject({ amount: 5000, day: 10 });
    expect(b.meta.migrationNotes!.join(" ")).toContain("corrected");
    // The built-in list never touches entries that don't match.
    expect(migrateLegacy(legacyFixture(), null, TODAY).entries.find((e) => e.label === "Paycheck")!.amount).toBe(5000);
    expect(CORRECTIONS.every((c) => /^[0-9a-f]{8}$/.test(c.fp))).toBe(true);
  });

  it("does not migrate twice and does not overwrite the backup", () => {
    const { s } = seeded();
    loadBook(s, TODAY);
    const backup = s.getItem(LEGACY_BACKUP_KEY);
    const second = loadBook(s, TODAY);
    expect(second.migrated).toBe(false);
    expect(s.getItem(LEGACY_BACKUP_KEY)).toBe(backup);
    expect(second.book!.entries).toHaveLength(9);
  });

  it("returns null for a brand-new visitor", () => {
    expect(loadBook(new MemStorage(), TODAY).book).toBeNull();
  });

  it("leaves unreadable old data in place", () => {
    const s = new MemStorage();
    s.setItem(LEGACY_KEY, "{not json");
    expect(loadBook(s, TODAY).book).toBeNull();
    expect(s.getItem(LEGACY_KEY)).toBe("{not json");
  });
});

describe("month maths", () => {
  it("adds up December after the fix", () => {
    const { s } = seeded();
    const b = loadBook(s, TODAY).book!;
    const t = totals(inMonth(b.entries, "2026-12"), "PLN", {});
    expect(t.income).toBe(5000);
    expect(t.spent).toBe(3005);
    expect(t.saved).toBe(1900);
    expect(t.left).toBe(95);
    expect(t.savingsRate!).toBeCloseTo(0.38, 3);
  });

  it("subscriptions total 495 a month", () => {
    const { s } = seeded();
    const b = loadBook(s, TODAY).book!;
    expect(subscriptionTotals(b.subscriptions, "PLN", {}).month).toBe(495);
  });
});

describe("recurring salary", () => {
  it("posts January's paycheck on 10 Jan, once", () => {
    const { s } = seeded();
    const b = loadBook(s, TODAY).book!;
    expect(postRecurring(b, "2026-12-31").added).toHaveLength(0);
    expect(postRecurring(b, "2027-01-09").added).toHaveLength(0);
    const jan = postRecurring(b, "2027-01-10");
    expect(jan.added).toHaveLength(1);
    expect(jan.added[0]).toMatchObject({ date: "2027-01-10", amount: 5000, label: "Paycheck" });
    expect(postRecurring(jan.book, "2027-01-20").added).toHaveLength(0);
  });

  it("catches up missed months after a long break", () => {
    const { s } = seeded();
    const b = loadBook(s, TODAY).book!;
    const r = postRecurring(b, "2027-03-12");
    expect(r.added.map((e) => e.date).sort()).toEqual(["2027-01-10", "2027-02-10", "2027-03-10"]);
  });
});

describe("subscription hints", () => {
  it("sees that the lump Subscription entry covers video, Grok, Google and ChatGPT", () => {
    const { s } = seeded();
    const b = loadBook(s, TODAY).book!;
    const cov = coverage(b, "2026-12");
    expect([...cov.keys()].sort()).toEqual(["s1", "s2", "s3", "s6"]);
  });

  it("flags Internet as double and Transportation as missing, nothing else", () => {
    const { s } = seeded();
    const b = loadBook(s, TODAY).book!;
    const h = subscriptionHints(b, "2026-12");
    expect(h.map((x) => `${x.kind}:${x.subscription.name}`).sort()).toEqual(["double:Internet", "missing:Transportation"]);
  });

  it("hides dismissed hints and never changes data", () => {
    const { s } = seeded();
    const b = loadBook(s, TODAY).book!;
    const before = JSON.stringify(b);
    const h = subscriptionHints(b, "2026-12");
    expect(JSON.stringify(b)).toBe(before);
    b.settings.dismissedHints.push(h[0].id);
    expect(subscriptionHints(b, "2026-12")).toHaveLength(1);
  });
});

describe("backup", () => {
  it("round-trips export and import", () => {
    const { s } = seeded();
    const b = loadBook(s, TODAY).book!;
    const back = importJson(exportJson(b), TODAY);
    expect(back.entries).toEqual(b.entries);
    expect(back.subscriptions).toEqual(b.subscriptions);
    expect(back.recurring).toEqual(b.recurring);
  });

  it("imports the old app's data too", () => {
    const back = importJson(JSON.stringify(legacyFixture()), TODAY);
    expect(back.entries).toHaveLength(9);
    expect(back.recurring).toHaveLength(1);
  });

  it("rejects files that are not backups", () => {
    expect(() => importJson('{"hello":1}', TODAY)).toThrow();
  });

  it("saves and reloads a book", () => {
    const s = new MemStorage();
    const b = emptyBook();
    b.entries.push({ id: "e1", date: "2026-12-01", type: "expense", category: "Rent", label: "Rent", amount: 10, currency: "PLN" });
    saveBook(s, b);
    expect(loadBook(s, TODAY).book!.entries).toHaveLength(1);
  });
});
