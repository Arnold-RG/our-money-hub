import { Plus, Receipt, TriangleAlert, Info, Link2 } from "lucide-react";
import { useApp } from "../state";
import { monthlyCost, nextCharge, subscriptionTotals, inMonth, totals } from "../lib/calc";
import { coverage, subscriptionHints } from "../lib/hints";
import { categoryColor } from "../lib/categories";
import { convert, fmt, fmtBare } from "../lib/money";
import { shortDate, today as todayIso } from "../lib/dates";
import { pct } from "../lib/insights";
import { Empty } from "../components/ui";

export function Subscriptions() {
  const { book, month, cur, rates, today, openSheet, update } = useApp();
  const b = book!;
  const tot = subscriptionTotals(b.subscriptions, cur, rates);
  const income = totals(inMonth(b.entries, month), cur, rates).income;
  const hints = subscriptionHints(b, month);
  const cov = coverage(b, month);
  const subs = [...b.subscriptions].sort((x, y) => convert(monthlyCost(y), y.currency, cur, rates) - convert(monthlyCost(x), x.currency, cur, rates));

  return (
    <div className="grid stagger">
      <section className="card hero" aria-label="Subscriptions total">
        <div className="eyebrow">Subscriptions</div>
        <div className="stat-row" style={{ marginTop: 8 }}>
          <div className="stat"><div className="v num">{fmtBare(tot.month, cur, { smart: true })}</div><div className="l">{cur} / month</div></div>
          <div className="stat"><div className="v num">{fmtBare(tot.year, cur, { smart: true })}</div><div className="l">{cur} / year</div></div>
          <div className="stat"><div className="v num">{income > 0 ? pct(tot.month / income) : b.subscriptions.length}</div><div className="l">{income > 0 ? "of income" : "subscriptions"}</div></div>
        </div>
      </section>

      {hints.map((h) => (
        <div key={h.id} className={`hint ${h.kind === "missing" ? "info" : ""}`} role="note">
          <span className="ico">{h.kind === "double" ? <TriangleAlert size={17} /> : <Info size={17} />}</span>
          <div>
            <b>{h.title}</b>
            <p>{h.body}</p>
            <div className="hint-actions">
              {h.kind === "missing" && <button className="btn small secondary" onClick={() => openSheet({ kind: "entry", preset: { type: "expense", label: h.subscription.name, amount: h.subscription.amount, currency: h.subscription.currency, category: "Subscriptions", date: todayIso() } })}>Log it in Money</button>}
              {h.kind === "double" && <button className="btn small secondary" onClick={() => openSheet({ kind: "subscription", item: h.subscription })}>Review</button>}
              <button className="btn small ghost" onClick={() => update((bk) => ({ ...bk, settings: { ...bk.settings, dismissedHints: [...bk.settings.dismissedHints, h.id] } }), "Hint hidden")}>Dismiss</button>
            </div>
          </div>
        </div>
      ))}

      <section className="card" aria-labelledby="s-h">
        <div className="card-head"><h2 id="s-h">{b.subscriptions.length} subscription{b.subscriptions.length === 1 ? "" : "s"}</h2><button className="btn small primary" onClick={() => openSheet({ kind: "subscription" })}><Plus size={16} />Add</button></div>
        {subs.length ? (
          <ul className="list">
            {subs.map((s) => {
              const m = convert(monthlyCost(s), s.currency, cur, rates);
              const share = tot.month > 0 ? m / tot.month : 0;
              const c = categoryColor(s.name);
              const inEntry = cov.get(s.id);
              return (
                <li key={s.id}>
                  <button type="button" className="row" style={{ gridTemplateColumns: "44px minmax(0,1fr) auto" }} onClick={() => openSheet({ kind: "subscription", item: s })} aria-label={`${s.name}, ${fmt(s.amount, s.currency)} ${s.cycle}. Edit`}>
                    <span className="logo-tile" style={{ background: c }}>{s.name.trim().charAt(0).toUpperCase()}</span>
                    <span style={{ minWidth: 0 }}>
                      <span className="title"><span>{s.name}</span>{inEntry && <span className="badge soft" title={`Included in “${inEntry.label}”`}><Link2 size={11} />in “{inEntry.label}”</span>}</span>
                      <span className="sub">{pct(share)} of total · next {shortDate(nextCharge(s, today)).replace(/ \d{4}$/, "")}{s.cycle === "yearly" ? " · yearly" : ""}</span>
                    </span>
                    <span className="amt num">{fmt(s.amount, s.currency, { smart: true })}{s.currency !== cur ? <small>≈ {fmt(m, cur, { smart: true })}/mo</small> : s.cycle === "yearly" ? <small>{fmt(m, cur, { smart: true })}/mo</small> : null}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : <Empty icon={<Receipt />} title="No subscriptions yet" body="Add the things you pay for every month or year to see what they cost together." action={<button className="btn primary small" onClick={() => openSheet({ kind: "subscription" })}><Plus size={16} />Add a subscription</button>} />}
      </section>
    </div>
  );
}
