import { describe, expect, it } from "vitest";
import { legacyFixture, MemStorage } from "./fixtures";
import { LEGACY_KEY, loadBook } from "../src/lib/store";
import { allocation, analyse, health, projection, recommendations, savedSoFar } from "../src/lib/advisor";

const T = "2026-12-05";
function book() {
  const s = new MemStorage();
  s.setItem(LEGACY_KEY, JSON.stringify(legacyFixture()));
  return loadBook(s, T).book!;
}

describe("budget advisor", () => {
  it("splits the month into needs, wants and savings", () => {
    const a = analyse(book(), "2026-12", "PLN", {});
    expect(a.income).toBe(5000);
    expect(a.needs).toBe(2375); // rent, groceries, internet, family
    expect(a.wants).toBe(630); // subscriptions entry and personal spending
    expect(a.savings).toBe(1900);
    expect(a.unassigned).toBe(95);
    expect(a.target).toEqual({ needs: 50, wants: 30, savings: 20 });
  });

  it("scores health with reasons", () => {
    const b = book();
    const a = analyse(b, "2026-12", "PLN", {});
    const h = health(b, a, "2026-12-10", "PLN", {});
    expect(h.parts).toHaveLength(5);
    expect(h.score).toBeGreaterThan(60);
    expect(h.parts.find((p) => p.label === "Savings rate")!.points).toBe(30);
    expect(h.parts.every((p) => p.reason.length > 10)).toBe(true);
  });

  it("ranks concrete recommendations from the data", () => {
    const b = book();
    const a = analyse(b, "2026-12", "PLN", {});
    const r = recommendations(b, a, T, "PLN", {});
    const grok = r.find((x) => x.id.startsWith("sub:s2"))!;
    expect(grok.title).toBe("Grok is 40% of your subscriptions");
    expect(grok.body.replace(/\u00a0/g, " ")).toContain("Cutting PLN 80 a month");
    expect(r.find((x) => x.id === "sub:ai-overlap")).toBeTruthy();
    expect(r.find((x) => x.id === "unassigned")).toBeTruthy();
    for (let i = 1; i < r.length; i++) expect(r[i - 1].yearly).toBeGreaterThanOrEqual(r[i].yearly);
  });

  it("allocates a payday by the target split and accepts a custom split", () => {
    const b = book();
    const al = allocation(analyse(b, "2026-12", "PLN", {}), 5000);
    expect(al).toMatchObject({ needs: 2500, wants: 1500, savings: 1000 });
    b.settings.split = { needs: 40, wants: 15, savings: 45 };
    const al2 = allocation(analyse(b, "2026-12", "PLN", {}), 5000);
    expect(al2.savings).toBe(2250);
  });

  it("projects savings and months covered", () => {
    const b = book();
    const s = savedSoFar(b, "2026-12-31", "PLN", {});
    expect(s.total).toBe(1900);
    expect(s.emergency).toBe(100);
    const p = projection(s.total, 1900, 2375, [6, 12, 24]);
    expect(p[1].total).toBe(1900 * 13);
    expect(p[0].cover!).toBeCloseTo((1900 * 7) / 2375, 5);
  });

  it("what-if overrides change the analysis without touching the book", () => {
    const b = book();
    const before = JSON.stringify(b);
    const a = analyse(b, "2026-12", "PLN", {}, { "Cloud & AI tools": 300 }, 2000);
    expect(a.wants).toBe(550);
    expect(a.savings).toBe(2000);
    expect(JSON.stringify(b)).toBe(before);
  });
});
