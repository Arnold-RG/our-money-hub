import type { EntryType } from "./types";

export const CATEGORIES: Record<EntryType, string[]> = {
  income: ["Salary", "Freelance", "Bonus", "Refund", "Other income"],
  expense: [
    "Rent", "Groceries", "Transport", "Phone & internet", "Subscriptions", "Cloud & AI tools",
    "Family support", "Eating out", "Health", "Shopping", "Education", "Utilities", "Personal", "Other",
  ],
  saving: ["Savings", "Emergency fund", "IKE retirement", "Investments", "Project fund"],
};

const COLORS: Record<string, string> = {
  Salary: "#c6f45e", Freelance: "#8ee6a8", Bonus: "#5eead4", Refund: "#a7f3d0", "Other income": "#86efac",
  Rent: "#34d399", Groceries: "#c6f45e", Transport: "#7dd3fc", "Phone & internet": "#5eead4",
  Subscriptions: "#a78bfa", "Cloud & AI tools": "#c4b5fd", "Family support": "#fbbf24", "Eating out": "#fb923c",
  Health: "#fb7185", Shopping: "#f9a8d4", Education: "#93c5fd", Utilities: "#67e8f9", Personal: "#fde68a", Other: "#94a3b8",
  Savings: "#4ade80", "Emergency fund": "#2dd4bf", "IKE retirement": "#a3e635", Investments: "#bef264", "Project fund": "#6ee7b7",
};
const FALLBACK = ["#34d399", "#c6f45e", "#5eead4", "#fbbf24", "#a78bfa", "#7dd3fc", "#fb7185", "#fde68a"];

export function categoryColor(name: string): string {
  if (COLORS[name]) return COLORS[name];
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return FALLBACK[h % FALLBACK.length];
}

export function categoriesFor(type: EntryType, extra: string[] = []): string[] {
  const set = new Set(CATEGORIES[type]);
  for (const c of extra) if (c) set.add(c);
  return [...set];
}

export const TYPE_LABEL: Record<EntryType, string> = { income: "Income", expense: "Expense", saving: "Saving" };
