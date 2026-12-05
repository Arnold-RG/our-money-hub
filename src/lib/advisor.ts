// Budget Advisor: rule-based analysis of income and spending, worked out on the device.
// No AI service and no network calls: every number comes from the book passed in.
import { byCategory, inMonth, monthlyCost, subscriptionTotals, totals } from "./calc";
import { addMonths, monthLabel } from "./dates";
import { convert, fmt, type Rates } from "./money";
import type { Book, Currency, Split } from "./types";

export type Bucket = "needs" | "wants" | "savings";

const NEEDS = new Set(["Rent", "Groceries", "Transport", "Phone & internet", "Utilities", "Health", "Family support", "Education", "Housing", "Mortgage", "Insurance", "Childcare"]);
export function bucketOf(category: string): Bucket {
  return NEEDS.has(category) ? "needs" : "wants";
}

export interface Analysis {
  key: string;
  income: number;
  needs: number;
  wants: number;
  savings: number;
  unassigned: number;
  actual: Split; // % of income
  target: Split;
  cats: { category: string; total: number; bucket: Bucket }[];
}

export function analyse(book: Book, key: string, to: Currency, rates: Rates, overrides?: Record<string, number>, savingsOverride?: number): Analysis {
  const entries = inMonth(book.entries, key);
  const t = totals(entries, to, rates);
  const income = t.income;
  let cats = byCategory(entries, "expense", to, rates).map((c) => ({ ...c, bucket: bucketOf(c.category) }));
  if (overrides) cats = cats.map((c) => (c.category in overrides ? { ...c, total: overrides[c.category] } : c));
  const needs = cats.filter((c) => c.bucket === "needs").reduce((s, c) => s + c.total, 0);
  const wants = cats.filter((c) => c.bucket === "wants").reduce((s, c) => s + c.total, 0);
  const savings = savingsOverride ?? t.saved;
  const p = (v: number) => (income > 0 ? Math.round((v / income) * 1000) / 10 : 0);
  return {
    key, income, needs, wants, savings,
    unassigned: income - needs - wants - savings,
    actual: { needs: p(needs), wants: p(wants), savings: p(savings) },
    target: book.settings.split,
    cats,
  };
}

/** All money put aside so far, and the part marked as an emergency fund. */
export function savedSoFar(book: Book, upToIso: string, to: Currency, rates: Rates) {
  let total = 0, emergency = 0;
  for (const e of book.entries) {
    if (e.type !== "saving" || e.date > upToIso) continue;
    const v = convert(e.amount, e.currency, to, rates);
    total += v;
    if (/emergenc/i.test(e.category) || /emergenc/i.test(e.label)) emergency += v;
  }
  return { total, emergency };
}

export interface ScorePart { label: string; points: number; max: number; reason: string }
export interface Health { score: number; grade: "Excellent" | "Good" | "Fair" | "Needs work"; parts: ScorePart[] }

export function health(book: Book, a: Analysis, todayIso: string, to: Currency, rates: Rates): Health {
  const parts: ScorePart[] = [];
  const money = (v: number) => fmt(v, to, { smart: true });
  const inc = a.income;
  const clamp = (x: number) => Math.max(0, Math.min(1, x));
  if (inc <= 0) return { score: 0, grade: "Needs work", parts: [{ label: "Income", points: 0, max: 100, reason: "Log this month's income to get a score." }] };

  const rate = a.savings / inc;
  const target = a.target.savings / 100;
  parts.push({ label: "Savings rate", max: 30, points: Math.round(30 * clamp(rate / Math.max(target, 0.01))), reason: rate >= target ? `You save ${Math.round(rate * 100)}% of income, at or above your ${a.target.savings}% target.` : `You save ${Math.round(rate * 100)}% of income; your target is ${a.target.savings}%.` });

  const spent = (a.needs + a.wants) / inc;
  const spendTarget = (a.target.needs + a.target.wants) / 100;
  parts.push({ label: "Spending vs income", max: 20, points: Math.round(20 * clamp(1 - Math.max(0, spent - spendTarget) / 0.3)), reason: spent <= spendTarget ? `Spending is ${Math.round(spent * 100)}% of income, inside your ${Math.round(spendTarget * 100)}% plan.` : `Spending is ${Math.round(spent * 100)}% of income, over your ${Math.round(spendTarget * 100)}% plan.` });

  const housing = a.cats.filter((c) => ["Rent", "Utilities", "Housing", "Mortgage"].includes(c.category)).reduce((s, c) => s + c.total, 0) / inc;
  const hLimit = book.settings.thresholds.housing / 100;
  parts.push({ label: "Housing cost", max: 15, points: Math.round(15 * clamp(1 - Math.max(0, housing - hLimit) / 0.2)), reason: housing <= hLimit ? `Housing takes ${Math.round(housing * 100)}% of income, under the ${Math.round(hLimit * 100)}% guideline.` : `Housing takes ${Math.round(housing * 100)}% of income, over the ${Math.round(hLimit * 100)}% guideline.` });

  const subs = subscriptionTotals(book.subscriptions, to, rates).month / inc;
  const sLimit = book.settings.thresholds.subscriptions / 100;
  parts.push({ label: "Subscriptions", max: 15, points: Math.round(15 * clamp(1 - Math.max(0, subs - sLimit) / 0.1)), reason: subs <= sLimit ? `Subscriptions are ${Math.round(subs * 100)}% of income, under ${Math.round(sLimit * 100)}%.` : `Subscriptions are ${Math.round(subs * 100)}% of income, over ${Math.round(sLimit * 100)}%.` });

  const ef = savedSoFar(book, todayIso, to, rates);
  const monthlyNeeds = a.needs || a.needs + a.wants;
  const months = monthlyNeeds > 0 ? ef.total / monthlyNeeds : 0;
  parts.push({ label: "Safety cushion", max: 20, points: Math.round(20 * clamp(months / 6)), reason: `Your savings so far (${money(ef.total)}) cover ${months.toFixed(1)} months of essential costs; 6 months is a common goal.` });

  const score = parts.reduce((s, p) => s + p.points, 0);
  const grade = score >= 85 ? "Excellent" : score >= 70 ? "Good" : score >= 50 ? "Fair" : "Needs work";
  return { score, grade, parts };
}

export interface Recommendation { id: string; title: string; body: string; yearly: number; kind: "cut" | "save" | "budget" | "cushion" }

export function recommendations(book: Book, a: Analysis, todayIso: string, to: Currency, rates: Rates): Recommendation[] {
  const out: Recommendation[] = [];
  const money = (v: number) => fmt(v, to, { smart: true });
  const round = (v: number, step = 10) => Math.max(step, Math.round(v / step) * step);
  const inc = a.income;
  if (inc <= 0) return out;

  // Biggest subscription.
  if (book.subscriptions.length) {
    const st = subscriptionTotals(book.subscriptions, to, rates).month;
    const subs = [...book.subscriptions].map((s) => ({ s, m: convert(monthlyCost(s), s.currency, to, rates) })).sort((x, y) => y.m - x.m);
    const top = subs[0];
    if (top && st > 0 && top.m / st >= 0.3) {
      const cut = round(top.m * 0.4);
      out.push({ id: `sub:${top.s.id}`, kind: "cut", yearly: cut * 12, title: `${top.s.name} is ${Math.round((top.m / st) * 100)}% of your subscriptions`, body: `${top.s.name} costs ${money(top.m)} a month. Cutting ${money(cut)} a month (a cheaper plan, or pausing it some months) adds ${money(cut * 12)} a year to savings.` });
    }
    const overlap = subs.filter((x) => /chatgpt|grok|claude|gemini|copilot|perplexity|openai/i.test(x.s.name));
    if (overlap.length >= 2) {
      const cheapest = overlap.reduce((m, x) => (x.m < m.m ? x : m));
      out.push({ id: "sub:ai-overlap", kind: "cut", yearly: cheapest.m * 12, title: `You pay for ${overlap.length} AI assistants`, body: `${overlap.map((x) => x.s.name).join(", ")} together cost ${money(overlap.reduce((s, x) => s + x.m, 0))} a month. Keeping one could save about ${money(cheapest.m * 12)} a year.` });
    }
  }

  // Wants above target.
  const wantsTarget = (a.target.wants / 100) * inc;
  if (a.wants > wantsTarget) {
    const over = a.wants - wantsTarget;
    out.push({ id: "wants", kind: "cut", yearly: over * 12, title: `Wants are ${Math.round(a.actual.wants)}% of income, over your ${a.target.wants}%`, body: `Bringing them back to ${money(wantsTarget)} frees ${money(over)} a month, ${money(over * 12)} a year.` });
  }

  // Money left without a job.
  if (a.unassigned > 50) {
    out.push({ id: "unassigned", kind: "save", yearly: a.unassigned * 12, title: `${money(a.unassigned)} is left without a plan this month`, body: `Moving it to savings on payday would add ${money(a.unassigned * 12)} a year. Leave some if you need a buffer for surprises.` });
  }

  // Savings below target.
  const saveTarget = (a.target.savings / 100) * inc;
  if (a.savings < saveTarget) {
    const gap = saveTarget - a.savings;
    out.push({ id: "save-gap", kind: "save", yearly: gap * 12, title: `Save ${money(gap)} more a month to reach ${a.target.savings}%`, body: `That's ${money(gap * 12)} a year. A standing transfer on payday makes it automatic.` });
  }

  // Emergency cushion.
  const ef = savedSoFar(book, todayIso, to, rates);
  const essentials = a.needs;
  if (essentials > 0) {
    const goal = essentials * 6;
    if (ef.total < goal) {
      const perMonth = a.savings > 0 ? a.savings : saveTarget;
      const months = perMonth > 0 ? Math.ceil((goal - ef.total) / perMonth) : null;
      out.push({ id: "cushion", kind: "cushion", yearly: 0, title: `Build a 6-month safety cushion of ${money(goal)}`, body: months ? `At ${money(perMonth)} a month you get there in about ${months} month${months === 1 ? "" : "s"} (by ${monthLabel(addMonths(todayIso.slice(0, 7), months))}).` : `Start with a small monthly transfer to an emergency fund.` });
    }
  }

  // Spending categories without a budget.
  const noBudget = a.cats.filter((c) => !book.budgets.some((b) => b.category === c.category) && c.total > 0);
  if (noBudget.length) {
    out.push({ id: "budgets", kind: "budget", yearly: 0, title: `Set budgets for ${noBudget.length} categor${noBudget.length === 1 ? "y" : "ies"}`, body: `${noBudget.slice(0, 4).map((c) => c.category).join(", ")}${noBudget.length > 4 ? " and more" : ""} have spending but no limit. Use the what-if planner below to set them in one go.` });
  }

  return out.sort((x, y) => y.yearly - x.yearly);
}

/** Ideal allocation of one payday by the target split, with the current fixed costs placed first. */
export function allocation(a: Analysis, pay: number) {
  const s = a.target;
  return {
    pay,
    needs: (pay * s.needs) / 100,
    wants: (pay * s.wants) / 100,
    savings: (pay * s.savings) / 100,
    fixedNeeds: a.needs,
    needsRoom: (pay * s.needs) / 100 - a.needs,
  };
}

export function projection(start: number, perMonth: number, monthlyEssentials: number, months: number[]) {
  return months.map((m) => {
    const total = start + perMonth * m;
    return { months: m, total, cover: monthlyEssentials > 0 ? total / monthlyEssentials : null };
  });
}
