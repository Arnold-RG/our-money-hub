// SAMPLE DATA ONLY. Every name, amount and date here is invented for the public demo.
// Nothing in this file comes from a real account, person or bank.
export const DEMO_VERSION = 1;

export const CATEGORIES = {
  income: ["Salary", "Freelance", "Other income"],
  expense: ["Rent", "Groceries", "Transport", "Phone & internet", "Eating out", "Family support", "Cloud & AI tools", "Health", "Other"],
  saving: ["Emergency fund", "IKE retirement", "Project fund"],
};

function iso(d) {
  return d.toISOString().slice(0, 10);
}

function day(y, m, d) {
  // clamp to month length
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(d, last)));
}

// Deterministic sample transactions for the 6 months up to `today`.
export function buildDemo(today = new Date()) {
  const tx = [];
  let id = 1;
  const add = (date, type, category, label, amount, currency, account) => {
    if (date > today) return;
    tx.push({ id: `d${id++}`, date: iso(date), type, category, label, amount, currency, account });
  };
  for (let back = 5; back >= 0; back -= 1) {
    const base = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - back, 1));
    const y = base.getUTCFullYear();
    const m = base.getUTCMonth();
    const wobble = [0, 120, -80, 60, -40, 90][back];
    add(day(y, m, 1), "expense", "Rent", "Flat rent (sample)", 2400, "PLN", "Sample bank");
    add(day(y, m, 2), "expense", "Phone & internet", "Mobile and fibre plan", 119, "PLN", "Sample bank");
    add(day(y, m, 3), "expense", "Cloud & AI tools", "Hosting and AI tools", 24, "USD", "Sample card");
    add(day(y, m, 5), "expense", "Groceries", "Weekly groceries", 210 + wobble / 4, "PLN", "Sample card");
    add(day(y, m, 8), "expense", "Transport", "Monthly transit pass", 110, "PLN", "Sample card");
    add(day(y, m, 10), "income", "Salary", "Salary (sample employer)", 7800, "PLN", "Sample bank");
    add(day(y, m, 12), "expense", "Groceries", "Weekly groceries", 185 + wobble / 3, "PLN", "Sample card");
    add(day(y, m, 14), "expense", "Family support", "Family transfer (sample)", 150000, "RWF", "Sample mobile wallet");
    add(day(y, m, 15), "saving", "Emergency fund", "Move to savings", 600, "PLN", "Sample savings");
    add(day(y, m, 16), "saving", "IKE retirement", "IKE contribution", 400, "PLN", "Sample savings");
    add(day(y, m, 18), "expense", "Eating out", "Dinner out", 95 + wobble / 2, "PLN", "Sample card");
    add(day(y, m, 19), "expense", "Groceries", "Weekly groceries", 198, "PLN", "Sample card");
    if (back % 2 === 0) add(day(y, m, 21), "income", "Freelance", "Website project (sample client)", 450 + wobble, "EUR", "Sample bank");
    if (back === 3) add(day(y, m, 22), "expense", "Health", "Dentist check-up", 300, "PLN", "Sample card");
    if (back === 1) add(day(y, m, 23), "expense", "Other", "Winter jacket", 389, "PLN", "Sample card");
    add(day(y, m, 26), "expense", "Groceries", "Weekly groceries", 205, "PLN", "Sample card");
    add(day(y, m, 27), "saving", "Project fund", "Put aside for a project", 250, "PLN", "Sample savings");
  }
  tx.sort((a, b) => b.date.localeCompare(a.date) || (a.id < b.id ? 1 : -1));

  return {
    version: DEMO_VERSION,
    demo: true,
    createdAt: today.toISOString(),
    currency: "PLN",
    transactions: tx,
    accounts: [
      { id: "a1", name: "Sample bank", kind: "Bank", balance: 8420, currency: "PLN" },
      { id: "a2", name: "Sample card", kind: "Card", balance: -640, currency: "PLN" },
      { id: "a3", name: "Sample savings", kind: "Savings", balance: 14250, currency: "PLN" },
      { id: "a4", name: "Sample mobile wallet", kind: "Mobile money", balance: 320000, currency: "RWF" },
      { id: "a5", name: "Sample euro account", kind: "Bank", balance: 1150, currency: "EUR" },
    ],
    budgets: [
      { id: "b1", category: "Groceries", limit: 900, currency: "PLN" },
      { id: "b2", category: "Eating out", limit: 250, currency: "PLN" },
      { id: "b3", category: "Transport", limit: 150, currency: "PLN" },
      { id: "b4", category: "Cloud & AI tools", limit: 40, currency: "USD" },
      { id: "b5", category: "Family support", limit: 200000, currency: "RWF" },
    ],
    subscriptions: [
      { id: "s1", name: "Music streaming", amount: 23.99, currency: "PLN", cycle: "monthly", day: 4 },
      { id: "s2", name: "Cloud storage", amount: 9.99, currency: "USD", cycle: "monthly", day: 11 },
      { id: "s3", name: "Domain renewal", amount: 15, currency: "EUR", cycle: "yearly", day: 20, month: 3 },
      { id: "s4", name: "Gym", amount: 139, currency: "PLN", cycle: "monthly", day: 1 },
    ],
    goals: [
      { id: "g1", name: "Laptop upgrade", target: 6500, saved: 2750, currency: "PLN", due: iso(day(today.getUTCFullYear(), today.getUTCMonth() + 5, 1)) },
      { id: "g2", name: "Trip to Kigali", target: 2200, saved: 900, currency: "EUR", due: iso(day(today.getUTCFullYear(), today.getUTCMonth() + 8, 15)) },
      { id: "g3", name: "Online course", target: 1200, saved: 1200, currency: "PLN", due: iso(day(today.getUTCFullYear(), today.getUTCMonth() + 1, 10)) },
    ],
  };
}
