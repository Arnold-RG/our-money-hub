import { useMemo, useState } from "react";
import { Search, ListFilter, Plus } from "lucide-react";
import { useApp } from "../state";
import { monthsWithData, totals } from "../lib/calc";
import { dayLabel, monthLabel, monthKey } from "../lib/dates";
import { fmt } from "../lib/money";
import type { EntryType } from "../lib/types";
import { Empty } from "../components/ui";
import { EntryRow } from "./common";

export function Transactions() {
  const { book, month, cur, rates, today, openSheet } = useApp();
  const b = book!;
  const [m, setM] = useState<string>(month);
  const [type, setType] = useState<EntryType | "all">("all");
  const [cat, setCat] = useState("all");
  const [q, setQ] = useState("");
  const months = monthsWithData(b, monthKey(today));
  const cats = useMemo(() => [...new Set(b.entries.map((e) => e.category))].sort(), [b]);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return b.entries.filter((e) =>
      (m === "all" || monthKey(e.date) === m) &&
      (type === "all" || e.type === type) &&
      (cat === "all" || e.category === cat) &&
      (!needle || `${e.label} ${e.category} ${e.account ?? ""} ${e.note ?? ""} ${e.amount}`.toLowerCase().includes(needle)));
  }, [b, m, type, cat, q]);
  const t = totals(list, cur, rates);
  const groups = useMemo(() => {
    const g = new Map<string, typeof list>();
    for (const e of list) g.set(e.date, [...(g.get(e.date) ?? []), e]);
    return [...g.entries()];
  }, [list]);
  const filtered = m !== month || type !== "all" || cat !== "all" || !!q;

  return (
    <div className="grid">
      <div className="filters">
        <label className="search">
          <Search size={17} />
          <span className="sr-only">Search entries</span>
          <input className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search label, category, account" enterKeyHint="search" />
        </label>
        <div className="filter-row" role="group" aria-label="Filters">
          <label className="sr-only" htmlFor="f-month">Month</label>
          <select id="f-month" className="select-pill" value={m} onChange={(e) => setM(e.target.value)}>
            <option value="all">All months</option>
            {months.map((k) => <option key={k} value={k}>{monthLabel(k)}</option>)}
          </select>
          {(["all", "income", "expense", "saving"] as const).map((k) => (
            <button key={k} type="button" className="pill" aria-pressed={type === k} onClick={() => setType(k)}>{k === "all" ? "All" : k === "income" ? "Income" : k === "expense" ? "Expenses" : "Savings"}</button>
          ))}
          <label className="sr-only" htmlFor="f-cat">Category</label>
          <select id="f-cat" className="select-pill" value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="all">All categories</option>
            {cats.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div className="summary-strip" aria-live="polite">
          <span><b>{list.length}</b> {list.length === 1 ? "entry" : "entries"}</span>
          <span>In <b className="num pos">{fmt(t.income, cur, { smart: true })}</b></span>
          <span>Out <b className="num neg">{fmt(t.spent, cur, { smart: true })}</b></span>
          <span>Saved <b className="num sav">{fmt(t.saved, cur, { smart: true })}</b></span>
        </div>
      </div>
      <section className="card" aria-label="Entries">
        {groups.length ? groups.map(([date, items]) => {
          const dt = totals(items, cur, rates);
          const net = dt.income - dt.spent - dt.saved;
          return (
            <div key={date}>
              <div className="day-head"><span>{dayLabel(date)}{date > today ? " · planned" : ""}</span><span className="num">{fmt(net, cur, { smart: true, sign: true })}</span></div>
              <ul className="list">{items.map((e) => <EntryRow key={e.id} e={e} />)}</ul>
            </div>
          );
        }) : (
          <Empty icon={<ListFilter />} title={filtered ? "No entries match" : "No entries yet"} body={filtered ? "Try another month or clear the search." : "Add income, spending or savings with the + button."}
            action={filtered ? <button className="btn secondary small" onClick={() => { setM("all"); setType("all"); setCat("all"); setQ(""); }}>Clear filters</button> : <button className="btn primary small" onClick={() => openSheet({ kind: "entry" })}><Plus size={16} />Add entry</button>} />
        )}
      </section>
    </div>
  );
}
