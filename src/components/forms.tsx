import { useMemo, useState, type FormEvent } from "react";
import { Trash2, Repeat } from "lucide-react";
import { useApp } from "../state";
import { CURRENCIES, CURRENCY_NAMES, convert, fmt, parseAmount } from "../lib/money";
import { categoriesFor, categoryColor } from "../lib/categories";
import { newId } from "../lib/id";
import { monthKey, today as todayIso } from "../lib/dates";
import type { Budget, Currency, Entry, EntryType, Goal, RecurringRule, Subscription } from "../lib/types";
import { CatIcon, Seg, Sheet, Switch, useSheetClose } from "./ui";

function useConfirm() {
  const [armed, setArmed] = useState(false);
  return { armed, arm: () => { setArmed(true); setTimeout(() => setArmed(false), 4000); } };
}

function AmountInput({ amount, setAmount, currency, setCurrency, err, label = "Amount" }: { amount: string; setAmount: (v: string) => void; currency: Currency; setCurrency: (c: Currency) => void; err?: string; label?: string }) {
  const { cur, rates } = useApp();
  const n = parseAmount(amount);
  const hint = n != null && currency !== cur ? `≈ ${fmt(convert(n, currency, cur, rates), cur, { smart: true })} in totals` : null;
  return (
    <div className="field">
      <span id="amt-l">{label}</span>
      <div className="amount-field">
        <input data-autofocus inputMode="decimal" autoComplete="off" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value)} aria-labelledby="amt-l" aria-invalid={!!err} />
        <select value={currency} onChange={(e) => setCurrency(e.target.value as Currency)} aria-label="Currency">
          {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
      {hint && <span className="dim" style={{ fontSize: 13 }}>{hint}</span>}
      {err && <span className="err" role="alert">{err}</span>}
    </div>
  );
}

export function EntryForm({ entry, preset }: { entry?: Entry; preset?: Partial<Entry> }) {
  const { book, update, cur } = useApp();
  const close = useSheetClose();
  const base = { ...preset, ...entry };
  const [type, setType] = useState<EntryType>(base.type ?? "expense");
  const [amount, setAmount] = useState(base.amount ? String(base.amount) : "");
  const [currency, setCurrency] = useState<Currency>(base.currency ?? cur);
  const [label, setLabel] = useState(base.label ?? "");
  const [category, setCategory] = useState(base.category ?? "");
  const [date, setDate] = useState(base.date ?? todayIso());
  const [account, setAccount] = useState(base.account ?? "");
  const [note, setNote] = useState(base.note ?? "");
  const [repeat, setRepeat] = useState(false);
  const [err, setErr] = useState<Record<string, string>>({});
  const del = useConfirm();
  const rule = entry?.recurringId ? book?.recurring.find((r) => r.id === entry.recurringId) : undefined;

  const used = useMemo(() => [...new Set((book?.entries ?? []).filter((e) => e.type === type).map((e) => e.category))], [book, type]);
  const cats = categoriesFor(type, used);
  const accounts = useMemo(() => [...new Set((book?.entries ?? []).map((e) => e.account).filter(Boolean) as string[])], [book]);
  const cat = category && cats.includes(category) ? category : category || cats[0];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const v = parseAmount(amount);
    const errs: Record<string, string> = {};
    if (v == null) errs.amount = "Enter an amount above zero.";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) errs.date = "Pick a date.";
    setErr(errs);
    if (Object.keys(errs).length) return;
    const item: Entry = {
      id: entry?.id ?? newId("e"),
      type, amount: v!, currency, date,
      label: label.trim() || cat,
      category: cat,
      ...(account.trim() ? { account: account.trim().slice(0, 40) } : {}),
      ...(note.trim() ? { note: note.trim().slice(0, 240) } : {}),
      ...(entry?.recurringId ? { recurringId: entry.recurringId } : {}),
    };
    update((b) => {
      let recurring = b.recurring;
      if (!entry && repeat) {
        const r: RecurringRule = { id: newId("r"), label: item.label, type, category: cat, amount: item.amount, currency, day: Number(date.slice(8, 10)), account: item.account, active: true, lastPosted: monthKey(date) };
        item.recurringId = r.id;
        recurring = [...recurring, r];
      }
      const entries = entry ? b.entries.map((x) => (x.id === entry.id ? item : x)) : [item, ...b.entries];
      entries.sort((a, z) => z.date.localeCompare(a.date));
      return { ...b, entries, recurring };
    }, entry ? "Entry updated" : `${type === "income" ? "Income" : type === "saving" ? "Saving" : "Expense"} added${repeat ? ", repeats monthly" : ""}`);
    close();
  };

  const remove = () => {
    if (!del.armed) return del.arm();
    update((b) => ({ ...b, entries: b.entries.filter((x) => x.id !== entry!.id) }), "Entry deleted", true);
    close();
  };

  return (
    <form className="form" onSubmit={submit} noValidate>
      <Seg label="Type" value={type} onChange={(t) => { setType(t); setCategory(""); }} options={[
        { value: "expense", label: "Expense", className: "t-expense" },
        { value: "income", label: "Income", className: "t-income" },
        { value: "saving", label: "Saving", className: "t-saving" },
      ]} />
      <AmountInput amount={amount} setAmount={setAmount} currency={currency} setCurrency={setCurrency} err={err.amount} />
      <label className="field"><span>What was it?</span><input value={label} onChange={(e) => setLabel(e.target.value)} placeholder={cat} maxLength={80} /></label>
      <div className="field">
        <span className="field-label" id="cat-l">Category</span>
        <div className="cat-chips" role="group" aria-labelledby="cat-l">
          {cats.map((c) => (
            <button type="button" key={c} className="cat-chip" aria-pressed={c === cat} style={c === cat ? { color: categoryColor(c) } : undefined} onClick={() => setCategory(c)}>
              <CatIcon category={c} size={20} /> <span style={{ color: c === cat ? "var(--text)" : undefined }}>{c}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="form-row">
        <label className="field"><span>Date</span><input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-invalid={!!err.date} /></label>
        <label className="field"><span>Account <small className="dim">(optional)</small></span><input value={account} onChange={(e) => setAccount(e.target.value)} list="acc-list" maxLength={40} placeholder="e.g. Bank" /></label>
        <datalist id="acc-list">{accounts.map((a) => <option key={a} value={a} />)}</datalist>
      </div>
      <label className="field"><span>Note <small className="dim">(optional)</small></span><textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={240} rows={2} /></label>
      {!entry && (
        <div className="switch-row">
          <div><b>Repeat every month</b><small>Added automatically on day {Number(date.slice(8, 10)) || 1}</small></div>
          <Switch checked={repeat} onChange={setRepeat} label="Repeat every month" />
        </div>
      )}
      {rule && <p className="dim" style={{ margin: 0, fontSize: 13 }}><Repeat size={13} style={{ display: "inline", verticalAlign: -2 }} /> Part of “{rule.label}”, repeating on day {rule.day}. Edit the rule in Settings.</p>}
      <div className="actions">
        {entry && <button type="button" className="btn danger" onClick={remove} aria-live="polite"><Trash2 size={17} />{del.armed ? "Tap again to delete" : "Delete"}</button>}
        <button type="submit" className="btn primary">{entry ? "Save changes" : "Add entry"}</button>
      </div>
    </form>
  );
}

export function SubscriptionForm({ item }: { item?: Subscription }) {
  const { update, cur } = useApp();
  const close = useSheetClose();
  const [name, setName] = useState(item?.name ?? "");
  const [amount, setAmount] = useState(item ? String(item.amount) : "");
  const [currency, setCurrency] = useState<Currency>(item?.currency ?? cur);
  const [cycle, setCycle] = useState<Subscription["cycle"]>(item?.cycle ?? "monthly");
  const [day, setDay] = useState(String(item?.day ?? 1));
  const [month, setMonthV] = useState(String(item?.month ?? new Date().getMonth() + 1));
  const [err, setErr] = useState<Record<string, string>>({});
  const del = useConfirm();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const v = parseAmount(amount);
    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = "Give it a name.";
    if (v == null) errs.amount = "Enter an amount above zero.";
    setErr(errs);
    if (Object.keys(errs).length) return;
    const s: Subscription = { id: item?.id ?? newId("s"), name: name.trim().slice(0, 60), amount: v!, currency, cycle, day: Math.min(31, Math.max(1, Number(day) || 1)), ...(cycle === "yearly" ? { month: Number(month) } : {}) };
    update((b) => ({ ...b, subscriptions: item ? b.subscriptions.map((x) => (x.id === item.id ? s : x)) : [...b.subscriptions, s] }), item ? "Subscription updated" : "Subscription added");
    close();
  };
  return (
    <form className="form" onSubmit={submit} noValidate>
      <label className="field"><span>Name</span><input data-autofocus value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="e.g. Music streaming" aria-invalid={!!err.name} />{err.name && <span className="err">{err.name}</span>}</label>
      <AmountInput amount={amount} setAmount={setAmount} currency={currency} setCurrency={setCurrency} err={err.amount} />
      <Seg label="Billing" value={cycle} onChange={setCycle} options={[{ value: "monthly", label: "Monthly" }, { value: "yearly", label: "Yearly" }]} />
      <div className="form-row">
        <label className="field"><span>Billing day</span><input inputMode="numeric" value={day} onChange={(e) => setDay(e.target.value.replace(/\D/g, "").slice(0, 2))} /></label>
        {cycle === "yearly" ? (
          <label className="field"><span>Month</span><select value={month} onChange={(e) => setMonthV(e.target.value)}>{Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{new Date(2026, i, 1).toLocaleDateString("en-GB", { month: "long" })}</option>)}</select></label>
        ) : <div />}
      </div>
      <div className="actions">
        {item && <button type="button" className="btn danger" onClick={() => { if (!del.armed) return del.arm(); update((b) => ({ ...b, subscriptions: b.subscriptions.filter((x) => x.id !== item.id) }), "Subscription deleted", true); close(); }}><Trash2 size={17} />{del.armed ? "Tap again" : "Delete"}</button>}
        <button type="submit" className="btn primary">{item ? "Save" : "Add subscription"}</button>
      </div>
    </form>
  );
}

export function BudgetForm({ item, preset }: { item?: Budget; preset?: Partial<Budget> }) {
  const { book, update, cur } = useApp();
  const close = useSheetClose();
  const used = new Set(book?.budgets.map((b) => b.category));
  const cats = categoriesFor("expense", (book?.entries ?? []).filter((e) => e.type === "expense").map((e) => e.category)).filter((c) => !used.has(c) || c === item?.category);
  const [category, setCategory] = useState(item?.category ?? preset?.category ?? cats[0] ?? "Other");
  const [amount, setAmount] = useState(item ? String(item.limit) : preset?.limit ? String(preset.limit) : "");
  const [currency, setCurrency] = useState<Currency>(item?.currency ?? cur);
  const [err, setErr] = useState("");
  const del = useConfirm();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const v = parseAmount(amount);
    if (v == null) return setErr("Enter a monthly limit above zero.");
    const b: Budget = { id: item?.id ?? newId("b"), category, limit: v, currency };
    update((bk) => ({ ...bk, budgets: item ? bk.budgets.map((x) => (x.id === item.id ? b : x)) : [...bk.budgets, b] }), item ? "Budget updated" : "Budget added");
    close();
  };
  return (
    <form className="form" onSubmit={submit} noValidate>
      <label className="field"><span>Category</span><select value={category} onChange={(e) => setCategory(e.target.value)}>{cats.map((c) => <option key={c}>{c}</option>)}</select></label>
      <AmountInput label="Monthly limit" amount={amount} setAmount={setAmount} currency={currency} setCurrency={setCurrency} err={err} />
      <div className="actions">
        {item && <button type="button" className="btn danger" onClick={() => { if (!del.armed) return del.arm(); update((b) => ({ ...b, budgets: b.budgets.filter((x) => x.id !== item.id) }), "Budget deleted", true); close(); }}><Trash2 size={17} />{del.armed ? "Tap again" : "Delete"}</button>}
        <button type="submit" className="btn primary">{item ? "Save" : "Add budget"}</button>
      </div>
    </form>
  );
}

export function GoalForm({ item }: { item?: Goal }) {
  const { update, cur } = useApp();
  const close = useSheetClose();
  const [name, setName] = useState(item?.name ?? "");
  const [amount, setAmount] = useState(item ? String(item.target) : "");
  const [saved, setSaved] = useState(item ? String(item.saved) : "");
  const [currency, setCurrency] = useState<Currency>(item?.currency ?? cur);
  const [due, setDue] = useState(item?.due ?? "");
  const [err, setErr] = useState<Record<string, string>>({});
  const del = useConfirm();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const t = parseAmount(amount);
    const sv = saved.trim() ? parseAmount(saved) : 0;
    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = "Give the goal a name.";
    if (t == null) errs.amount = "Enter a target above zero.";
    if (sv == null) errs.saved = "Enter a number.";
    setErr(errs);
    if (Object.keys(errs).length) return;
    const g: Goal = { id: item?.id ?? newId("g"), name: name.trim().slice(0, 60), target: t!, saved: sv ?? 0, currency, ...(due ? { due } : {}) };
    update((b) => ({ ...b, goals: item ? b.goals.map((x) => (x.id === item.id ? g : x)) : [...b.goals, g] }), item ? "Goal updated" : "Goal added");
    close();
  };
  return (
    <form className="form" onSubmit={submit} noValidate>
      <label className="field"><span>Goal</span><input data-autofocus value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="e.g. Emergency fund" aria-invalid={!!err.name} />{err.name && <span className="err">{err.name}</span>}</label>
      <AmountInput label="Target" amount={amount} setAmount={setAmount} currency={currency} setCurrency={setCurrency} err={err.amount} />
      <div className="form-row">
        <label className="field"><span>Saved so far</span><input inputMode="decimal" value={saved} onChange={(e) => setSaved(e.target.value)} placeholder="0" />{err.saved && <span className="err">{err.saved}</span>}</label>
        <label className="field"><span>Target date</span><input type="date" value={due} onChange={(e) => setDue(e.target.value)} /></label>
      </div>
      <div className="actions">
        {item && <button type="button" className="btn danger" onClick={() => { if (!del.armed) return del.arm(); update((b) => ({ ...b, goals: b.goals.filter((x) => x.id !== item.id) }), "Goal deleted", true); close(); }}><Trash2 size={17} />{del.armed ? "Tap again" : "Delete"}</button>}
        <button type="submit" className="btn primary">{item ? "Save" : "Add goal"}</button>
      </div>
    </form>
  );
}

export function RuleForm({ item }: { item?: RecurringRule }) {
  const { update, cur } = useApp();
  const close = useSheetClose();
  const [type, setType] = useState<EntryType>(item?.type ?? "income");
  const [label, setLabel] = useState(item?.label ?? "");
  const [amount, setAmount] = useState(item ? String(item.amount) : "");
  const [currency, setCurrency] = useState<Currency>(item?.currency ?? cur);
  const [category, setCategory] = useState(item?.category ?? "Salary");
  const [day, setDay] = useState(String(item?.day ?? 10));
  const [active, setActive] = useState(item?.active ?? true);
  const [err, setErr] = useState<Record<string, string>>({});
  const del = useConfirm();
  const cats = categoriesFor(type, [category]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const v = parseAmount(amount);
    const errs: Record<string, string> = {};
    if (!label.trim()) errs.label = "Give it a name.";
    if (v == null) errs.amount = "Enter an amount above zero.";
    setErr(errs);
    if (Object.keys(errs).length) return;
    const d = Math.min(31, Math.max(1, Number(day) || 1));
    const r: RecurringRule = { id: item?.id ?? newId("r"), label: label.trim().slice(0, 80), type, category: cats.includes(category) ? category : cats[0], amount: v!, currency, day: d, active, ...(item?.account ? { account: item.account } : {}), ...(item?.lastPosted ? { lastPosted: item.lastPosted } : {}) };
    update((b) => {
      const recurring = item ? b.recurring.map((x) => (x.id === item.id ? r : x)) : [...b.recurring, r];
      const isPay = r.type === "income" && /salary|pay/i.test(`${r.category} ${r.label}`);
      return { ...b, recurring, settings: isPay ? { ...b.settings, payday: d } : b.settings };
    }, item ? "Repeating entry updated. Past entries stay as they are." : "Repeating entry added");
    close();
  };
  return (
    <form className="form" onSubmit={submit} noValidate>
      <Seg label="Type" value={type} onChange={(t) => { setType(t); setCategory(categoriesFor(t)[0]); }} options={[{ value: "income", label: "Income", className: "t-income" }, { value: "expense", label: "Expense", className: "t-expense" }, { value: "saving", label: "Saving", className: "t-saving" }]} />
      <label className="field"><span>Name</span><input data-autofocus value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} placeholder="e.g. Salary" />{err.label && <span className="err">{err.label}</span>}</label>
      <AmountInput amount={amount} setAmount={setAmount} currency={currency} setCurrency={setCurrency} err={err.amount} />
      <div className="form-row">
        <label className="field"><span>Category</span><select value={category} onChange={(e) => setCategory(e.target.value)}>{cats.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label className="field"><span>Day of month</span><input inputMode="numeric" value={day} onChange={(e) => setDay(e.target.value.replace(/\D/g, "").slice(0, 2))} /></label>
      </div>
      <div className="switch-row"><div><b>Active</b><small>Adds an entry each month on day {Math.min(31, Math.max(1, Number(day) || 1))}</small></div><Switch checked={active} onChange={setActive} label="Active" /></div>
      <div className="actions">
        {item && <button type="button" className="btn danger" onClick={() => { if (!del.armed) return del.arm(); update((b) => ({ ...b, recurring: b.recurring.filter((x) => x.id !== item.id) }), "Repeating entry removed. Past entries stay.", true); close(); }}><Trash2 size={17} />{del.armed ? "Tap again" : "Delete"}</button>}
        <button type="submit" className="btn primary">{item ? "Save" : "Add"}</button>
      </div>
    </form>
  );
}

export function CurrencyPicker() {
  const { book, update, rates, fx } = useApp();
  const close = useSheetClose();
  const current = book?.settings.displayCurrency ?? "PLN";
  return (
    <div className="form">
      <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>Totals are converted with {fx ? `live rates from ${fx.source}` : "saved rates"}. Each entry keeps its own currency.</p>
      <div className="settings-list">
        {CURRENCIES.map((c) => (
          <button key={c} type="button" className="row" style={{ gridTemplateColumns: "40px minmax(0,1fr) auto" }} aria-pressed={c === current} onClick={() => { update((b) => ({ ...b, settings: { ...b.settings, displayCurrency: c } }), `Showing totals in ${c}`); close(); }}>
            <span className="cat-ico" style={{ color: c === current ? "var(--lime)" : "var(--muted)" }}><b style={{ position: "relative", fontSize: 12 }}>{c}</b></span>
            <span><span className="title">{CURRENCY_NAMES[c]}</span><span className="sub">{c === "PLN" ? "Base currency" : rates[c] ? `1 PLN = ${fmt(rates[c]!, c)}` : "Rate loading…"}</span></span>
            <span className="amt">{c === current ? <span className="badge">Showing</span> : null}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function SheetHost() {
  const { sheet, closeSheet } = useApp();
  if (!sheet) return null;
  const titles: Record<string, string> = {
    entry: sheet.kind === "entry" && sheet.entry ? "Edit entry" : "New entry",
    subscription: sheet.kind === "subscription" && sheet.item ? "Edit subscription" : "New subscription",
    budget: sheet.kind === "budget" && sheet.item ? "Edit budget" : "New budget",
    goal: sheet.kind === "goal" && sheet.item ? "Edit goal" : "New goal",
    rule: sheet.kind === "rule" && sheet.item ? "Edit repeating entry" : "New repeating entry",
    currency: "Show totals in",
  };
  return (
    <Sheet title={titles[sheet.kind]} onClose={closeSheet} key={JSON.stringify(sheet).slice(0, 200)}>
      {sheet.kind === "entry" && <EntryForm entry={sheet.entry} preset={sheet.preset} />}
      {sheet.kind === "subscription" && <SubscriptionForm item={sheet.item} />}
      {sheet.kind === "budget" && <BudgetForm item={sheet.item} preset={sheet.preset} />}
      {sheet.kind === "goal" && <GoalForm item={sheet.item} />}
      {sheet.kind === "rule" && <RuleForm item={sheet.item} />}
      {sheet.kind === "currency" && <CurrencyPicker />}
    </Sheet>
  );
}
