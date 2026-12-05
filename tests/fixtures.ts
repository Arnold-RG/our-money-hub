// A made-up ledger with the same SHAPE as data saved by the previous app (omh-demo-data-v1).
// Every number here is invented for tests.
export function legacyFixture() {
  return {
    version: 1,
    demo: true,
    createdAt: "2026-12-02T20:00:00.000Z",
    currency: "PLN",
    transactions: [
      { id: "t1", date: "2026-12-10", type: "expense", category: "Other", label: "Personal spending", amount: 250, currency: "PLN", account: "Sample bank" },
      { id: "t2", date: "2026-12-10", type: "saving", category: "Emergency fund", label: "Emergency", amount: 100, currency: "PLN", account: "Sample savings" },
      { id: "t3", date: "2026-12-10", type: "expense", category: "Cloud & AI tools", label: "Subscription", amount: 380, currency: "PLN", account: "Sample card" },
      { id: "t4", date: "2026-12-10", type: "expense", category: "Family support", label: "Family contribution", amount: 250, currency: "PLN", account: "Sample bank" },
      { id: "t5", date: "2026-12-10", type: "expense", category: "Groceries", label: "Groceries", amount: 600, currency: "PLN", account: "Sample card" },
      { id: "t6", date: "2026-12-03", type: "expense", category: "Phone & internet", label: "Internet bills", amount: 25, currency: "PLN", account: "Sample bank" },
      { id: "t7", date: "2026-12-03", type: "saving", category: "Other", label: "Personal saving", amount: 1800, currency: "PLN", account: "Sample savings" },
      { id: "t8", date: "2026-12-01", type: "expense", category: "Rent", label: "House rental", amount: 1500, currency: "PLN", account: "Sample bank" },
      { id: "t9", date: "2026-12-10", type: "income", category: "Salary", label: "Paycheck", amount: 5000, currency: "PLN", account: "Sample bank" },
    ],
    accounts: [{ id: "a1", name: "Sample bank", kind: "Bank", balance: 1000, currency: "PLN" }],
    budgets: [{ id: "b1", category: "Groceries", limit: 900, currency: "PLN" }],
    subscriptions: [
      { id: "s1", name: "Video streaming", amount: 25, currency: "PLN", cycle: "monthly", day: 1, month: 1 },
      { id: "s2", name: "Grok", amount: 200, currency: "PLN", cycle: "monthly", day: 1, month: 1 },
      { id: "s3", name: "Google cloud", amount: 45, currency: "PLN", cycle: "monthly", day: 1, month: 1 },
      { id: "s4", name: "Internet", amount: 25, currency: "PLN", cycle: "monthly", day: 1, month: 1 },
      { id: "s5", name: "Transportation", amount: 90, currency: "PLN", cycle: "monthly", day: 1, month: 1 },
      { id: "s6", name: "ChatGPT", amount: 110, currency: "PLN", cycle: "monthly", day: 1, month: 1 },
    ],
    goals: [],
  };
}

export class MemStorage {
  map = new Map<string, string>();
  getItem(k: string) { return this.map.has(k) ? this.map.get(k)! : null; }
  setItem(k: string, v: string) { this.map.set(k, String(v)); }
  removeItem(k: string) { this.map.delete(k); }
}
