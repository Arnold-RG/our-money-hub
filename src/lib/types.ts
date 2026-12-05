export type Currency = "PLN" | "RWF" | "USD" | "EUR" | "GBP";
export type EntryType = "income" | "expense" | "saving";
export type Cycle = "monthly" | "yearly";

export interface Entry {
  id: string;
  date: string; // YYYY-MM-DD
  type: EntryType;
  category: string;
  label: string;
  amount: number; // always positive; the type gives the sign
  currency: Currency;
  account?: string;
  note?: string;
  recurringId?: string;
}

export interface RecurringRule {
  id: string;
  label: string;
  type: EntryType;
  category: string;
  amount: number;
  currency: Currency;
  day: number; // 1-31, clamped to month length
  account?: string;
  active: boolean;
  lastPosted?: string; // YYYY-MM of the last month an entry was created
}

export interface Budget {
  id: string;
  category: string;
  limit: number;
  currency: Currency;
}

export interface Subscription {
  id: string;
  name: string;
  amount: number;
  currency: Currency;
  cycle: Cycle;
  day: number;
  month?: number; // 1-12, for yearly
  category?: string;
}

export interface Goal {
  id: string;
  name: string;
  target: number;
  saved: number;
  currency: Currency;
  due?: string;
}

export interface Account {
  id: string;
  name: string;
  kind?: string;
  balance?: number;
  currency?: Currency;
}

export interface Thresholds {
  budgetWarn: number; // % of a category budget that turns it yellow
  budgetAlert: number; // % that turns it red
  paceMargin: number; // points that spending may run ahead of the pay cycle before a warning
  spendWarn: number; // % of income spent that is worth a warning
  housing: number; // guideline shares of income, %
  subscriptions: number;
  food: number;
  transport: number;
  savingsMin: number; // savings rate below this gets a nudge
}

export interface Settings {
  displayCurrency: Currency;
  payday: number;
  dismissedHints: string[];
  thresholds: Thresholds;
  notify: boolean;
  split: Split; // the advisor's target split, % of income
}

export interface Split {
  needs: number;
  wants: number;
  savings: number;
}

export interface Meta {
  createdAt: string;
  updatedAt: string;
  migratedFrom?: string;
  migratedAt?: string;
  migrationNotes?: string[];
  sample?: boolean;
}

export interface Book {
  version: 2;
  entries: Entry[];
  recurring: RecurringRule[];
  budgets: Budget[];
  subscriptions: Subscription[];
  goals: Goal[];
  accounts: Account[];
  settings: Settings;
  meta: Meta;
}
