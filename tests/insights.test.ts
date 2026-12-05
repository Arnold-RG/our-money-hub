import { describe, expect, it } from "vitest";
import { legacyFixture, MemStorage } from "./fixtures";
import { LEGACY_KEY, loadBook } from "../src/lib/store";
import { categoryShares, insights, payCycle, spendingMeter } from "../src/lib/insights";

function book() {
  const s = new MemStorage();
  s.setItem(LEGACY_KEY, JSON.stringify(legacyFixture()));
  return loadBook(s, "2026-12-05").book!;
}

describe("spending insights", () => {
  it("shows each category as a share of income", () => {
    const sh = categoryShares(book(), "2026-12", "PLN", {});
    const rent = sh.find((c) => c.category === "Rent")!;
    expect(Math.round(rent.ofIncome! * 100)).toBe(30);
    expect(sh[0].category).toBe("Rent");
  });

  it("works out the 10th-to-10th pay cycle", () => {
    expect(payCycle("2026-12-05", 10)).toMatchObject({ start: "2026-11-10", end: "2026-12-10", daysLeft: 5 });
    expect(payCycle("2026-12-10", 10)).toMatchObject({ start: "2026-12-10", end: "2027-01-10", elapsed: 0 });
    expect(payCycle("2026-12-05", 10).elapsed).toBeCloseTo(25 / 30, 3);
  });

  it("meters spending against spendable money", () => {
    const m = spendingMeter(book(), "2026-12", "2026-12-05", "PLN", {});
    expect(m.spendable).toBe(3100);
    expect(m.spentToDate).toBe(1525);
    expect(m.planned).toBe(3005);
    expect(m.level).toBe("good");
    const late = spendingMeter(book(), "2026-12", "2026-12-12", "PLN", {});
    expect(late.spentToDate).toBe(3005);
    expect(late.level).toBe("alert"); // 97% used, 2 days into the cycle
  });

  it("explains subscriptions in plain words", () => {
    const list = insights(book(), "2026-12", "2026-12-05", "PLN", {});
    const subs = list.find((i) => i.id.startsWith("subs:"))!;
    expect(subs.title).toBe("Subscriptions are 10% of income; Grok is 40% of that");
    expect(subs.level).toBe("info");
    expect(list.find((i) => i.id.startsWith("spend:"))!.title).toBe("You're spending 60% of your income");
    expect(list.find((i) => i.id.startsWith("save:"))!.level).toBe("good");
    expect(list.find((i) => i.id.startsWith("g:housing"))!.level).toBe("good");
  });

  it("warns when a guideline or a budget is exceeded, using editable thresholds", () => {
    const b = book();
    b.settings.thresholds.housing = 20;
    b.settings.thresholds.subscriptions = 5;
    b.budgets = [{ id: "b1", category: "Groceries", limit: 620, currency: "PLN" }];
    const list = insights(b, "2026-12", "2026-12-05", "PLN", {});
    expect(list.find((i) => i.id.startsWith("g:housing"))!.level).toBe("alert");
    expect(list.find((i) => i.id.startsWith("subs:"))!.level).toBe("warn");
    expect(list.find((i) => i.id.startsWith("b:b1"))!.level).toBe("alert");
    expect(list[0].level).toBe("alert");
  });
});
