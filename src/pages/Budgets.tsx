import { Plus, Wallet } from "lucide-react";
import { useApp } from "../state";
import { budgetProgress, byCategory, inMonth, totals } from "../lib/calc";
import { budgetLevel, pct } from "../lib/insights";
import { convert, fmt, fmtIn } from "../lib/money";
import { monthLabel } from "../lib/dates";
import { CatIcon, Empty, Progress } from "../components/ui";

export function Budgets() {
  const { book, month, cur, rates, openSheet } = useApp();
  const b = book!;
  const prog = budgetProgress(b, month, rates);
  const entries = inMonth(b.entries, month);
  const income = totals(entries, cur, rates).income;
  const unbudgeted = byCategory(entries, "expense", cur, rates).filter((c) => !b.budgets.some((x) => x.category === c.category));
  const totalLimit = prog.reduce((s, p) => s + convert(p.budget.limit, p.budget.currency, cur, rates), 0);
  const totalUsed = prog.reduce((s, p) => s + convert(p.used, p.budget.currency, cur, rates), 0);
  const th = b.settings.thresholds;

  return (
    <div className="grid stagger">
      {prog.length > 0 && (
        <section className="card hero" aria-label="Budget summary">
          <div className="eyebrow">Budgets · {monthLabel(month)}</div>
          <div className="hero-amount num">{fmt(Math.max(0, totalLimit - totalUsed), cur, { smart: true })}</div>
          <div className="hero-sub">left of <span className="num">{fmt(totalLimit, cur, { smart: true })}</span> budgeted · {pct(totalLimit ? totalUsed / totalLimit : 0)} used{income > 0 ? ` · budgets cover ${pct(totalLimit / income)} of income` : ""}</div>
          <div style={{ marginTop: 14 }}><Progress ratio={totalLimit ? totalUsed / totalLimit : 0} level={budgetLevel(totalLimit ? totalUsed / totalLimit : 0, b)} label="All budgets used" /></div>
          <div className="legend"><span>Yellow from {th.budgetWarn}% · red from {th.budgetAlert}% (change in Settings)</span></div>
        </section>
      )}
      <section className="card" aria-labelledby="b-h">
        <div className="card-head"><h2 id="b-h">Category budgets</h2><button className="btn small primary" onClick={() => openSheet({ kind: "budget" })}><Plus size={16} />Add</button></div>
        {prog.length ? (
          <ul className="list">
            {prog.sort((x, y) => y.ratio - x.ratio).map((p) => {
              const lvl = budgetLevel(p.ratio, b);
              const share = income > 0 ? convert(p.used, p.budget.currency, cur, rates) / income : null;
              return (
                <li key={p.budget.id}>
                  <button type="button" className="row" style={{ gridTemplateColumns: "40px minmax(0,1fr)" }} onClick={() => openSheet({ kind: "budget", item: p.budget })} aria-label={`${p.budget.category} budget. Edit`}>
                    <CatIcon category={p.budget.category} />
                    <span style={{ minWidth: 0, display: "grid", gap: 7 }}>
                      <span className="budget-row" style={{ gap: 7 }}>
                        <span className="top"><b>{p.budget.category}</b><span className="num">{fmtIn(p.used, p.budget.currency, cur, rates, { smart: true })} / {fmtIn(p.budget.limit, p.budget.currency, cur, rates, { smart: true })}</span></span>
                        <Progress ratio={p.ratio} level={lvl} label={`${p.budget.category} budget used`} />
                        <span className="top" style={{ fontSize: 12 }}>
                          <span className={lvl === "alert" ? "neg" : lvl === "warn" ? "" : "dim"} style={lvl === "warn" ? { color: "var(--warn)" } : undefined}>{p.ratio >= 1 ? `Over by ${fmtIn(p.used - p.budget.limit, p.budget.currency, cur, rates, { smart: true })}` : `${Math.round(p.ratio * 100)}% used · ${fmtIn(p.budget.limit - p.used, p.budget.currency, cur, rates, { smart: true })} left`}</span>
                          <span className="dim">{share != null ? `${pct(share)} of income` : ""}</span>
                        </span>
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : <Empty icon={<Wallet />} title="No budgets yet" body="Set a monthly limit per category. You'll get a heads-up at 75% and an alert at 90%." action={<button className="btn primary small" onClick={() => openSheet({ kind: "budget" })}><Plus size={16} />Add a budget</button>} />}
      </section>
      {unbudgeted.length > 0 && (
        <section className="card" aria-labelledby="nb-h">
          <div className="card-head"><h2 id="nb-h">Spending without a budget</h2></div>
          <ul className="list">
            {unbudgeted.map((c) => (
              <li key={c.category}>
                <button type="button" className="row" onClick={() => openSheet({ kind: "budget", preset: { category: c.category, limit: Math.ceil(c.total / 10) * 10, currency: cur } })}>
                  <CatIcon category={c.category} />
                  <span style={{ minWidth: 0 }}><span className="title">{c.category}</span><span className="sub">{income > 0 ? `${pct(c.total / income)} of income · ` : ""}tap to set a budget</span></span>
                  <span className="amt num neg">{fmt(c.total, cur, { smart: true })}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
