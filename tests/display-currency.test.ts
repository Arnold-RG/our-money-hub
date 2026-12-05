import { describe, expect, it } from "vitest";
import { convert, decimals, fmt, fmtIn, fmtBare, fmtBareIn, type Rates } from "../src/lib/money";
import { totals, inMonth, budgetProgress, subscriptionTotals } from "../src/lib/calc";
import { insights } from "../src/lib/insights";
import { legacyFixture, MemStorage } from "./fixtures";
import { LEGACY_KEY, loadBook } from "../src/lib/store";
import type { Currency } from "../src/lib/types";

function sampleBook() {
  const s = new MemStorage();
  s.setItem(LEGACY_KEY, JSON.stringify(legacyFixture()));
  return loadBook(s, "2026-12-05").book!;
}

const nb = (s: string) => s.replace(/\u00a0/g, " ");
const rates: Rates = { RWF: 362, USD: 0.24, EUR: 0.22, GBP: 0.19 };
const CHAIN: Currency[] = ["PLN", "RWF", "USD", "EUR", "GBP", "PLN"];

describe("display currency conversion", () => {
  it("formats RWF with no decimals", () => {
    expect(decimals("RWF")).toBe(0);
    expect(nb(fmt(2_410_920, "RWF"))).toBe("RWF 2,410,920");
    expect(nb(fmt(2410.4, "RWF"))).toBe("RWF 2,410");
    expect(nb(fmt(6660 * 362, "RWF", { smart: true }))).toBe("RWF 2,410,920");
    expect(fmt(2_410_920, "RWF")).not.toMatch(/\./);
  });

  it("converts a PLN paycheck through RWF, USD, EUR, GBP and back", () => {
    const pay = 6660;
    const seen: Partial<Record<Currency, number>> = { PLN: pay };
    for (let i = 1; i < CHAIN.length; i++) {
      const from = CHAIN[i - 1], to = CHAIN[i];
      const v = convert(seen[from]!, from, to, rates);
      const direct = convert(pay, "PLN", to, rates);
      expect(v).toBeCloseTo(direct, 8);
      seen[to] = v;
    }
    expect(seen.PLN).toBeCloseTo(pay, 8);
    expect(convert(pay, "PLN", "RWF", rates)).toBe(2_410_920);
    expect(nb(fmtIn(pay, "PLN", "RWF", rates, { smart: true, sign: true }))).toBe("+RWF 2,410,920");
    expect(nb(fmtIn(pay, "PLN", "USD", rates, { smart: true }))).toBe("US$1,598.40");
    expect(nb(fmtIn(pay, "PLN", "EUR", rates, { smart: true }))).toBe("€1,465.20");
    expect(nb(fmtIn(pay, "PLN", "GBP", rates, { smart: true }))).toBe("£1,265.40");
  });

  it("keeps month totals consistent across display currencies", () => {
    const b = sampleBook();
    const pln = totals(inMonth(b.entries, "2026-12"), "PLN", rates);
    for (const to of ["RWF", "USD", "EUR", "GBP"] as Currency[]) {
      const t = totals(inMonth(b.entries, "2026-12"), to, rates);
      expect(t.income).toBeCloseTo(convert(pln.income, "PLN", to, rates), 6);
      expect(t.spent).toBeCloseTo(convert(pln.spent, "PLN", to, rates), 6);
      expect(t.saved).toBeCloseTo(convert(pln.saved, "PLN", to, rates), 6);
      expect(t.left).toBeCloseTo(convert(pln.left, "PLN", to, rates), 6);
    }
  });

  it("formats budget and insight amounts in the display currency", () => {
    const b = sampleBook();
    b.budgets = [{ id: "b1", category: "Groceries", limit: 500, currency: "PLN" }];
    const p = budgetProgress(b, "2026-12", rates)[0];
    expect(nb(fmtIn(p.used, p.budget.currency, "RWF", rates, { smart: true }))).toBe(nb(fmtIn(600, "PLN", "RWF", rates, { smart: true })));
    const list = insights(b, "2026-12", "2026-12-20", "RWF", rates);
    const grocery = list.find((i) => /Groceries/i.test(i.title) || /Groceries/i.test(i.body ?? ""));
    const body = list.map((i) => i.body ?? "").join(" | ");
    expect(body).not.toMatch(/PLN/);
    expect(body).toMatch(/RWF/);
    void grocery;
  });

  it("formats subscription totals in the display currency without changing stored amounts", () => {
    const b = sampleBook();
    const original = b.subscriptions.map((s) => ({ ...s }));
    const pln = subscriptionTotals(b.subscriptions, "PLN", rates).month;
    const rwf = subscriptionTotals(b.subscriptions, "RWF", rates).month;
    expect(rwf).toBeCloseTo(pln * 362, 6);
    expect(b.subscriptions).toEqual(original);
    expect(nb(fmtBareIn(200, "PLN", "RWF", rates, { smart: true }))).toBe("72,400");
  });

  it("does not mutate a stored amount when formatting for another currency", () => {
    const entry = { amount: 6660, currency: "PLN" as const };
    const shown = fmtIn(entry.amount, entry.currency, "RWF", rates, { smart: true });
    expect(nb(shown)).toBe("RWF 2,410,920");
    expect(entry.amount).toBe(6660);
    expect(entry.currency).toBe("PLN");
  });

  it("bare KPI figures stay uncompacted around a few million RWF", () => {
    expect(fmtBare(2_410_920, "RWF", { smart: true })).toBe("2,410,920");
  });
});
