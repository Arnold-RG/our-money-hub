import { Plus, Target, CalendarDays } from "lucide-react";
import { useApp } from "../state";
import { fmtIn } from "../lib/money";
import { daysBetween, shortDate } from "../lib/dates";
import { Ring } from "../components/charts";
import { Empty } from "../components/ui";

export function Goals() {
  const { book, today, openSheet, cur, rates } = useApp();
  const b = book!;
  return (
    <div className="grid stagger">
      <section className="card" aria-labelledby="g-h">
        <div className="card-head"><h2 id="g-h">Savings goals</h2><button className="btn small primary" onClick={() => openSheet({ kind: "goal" })}><Plus size={16} />Add</button></div>
        {b.goals.length ? (
          <ul className="list" style={{ display: "grid", gap: 6 }}>
            {b.goals.map((g) => {
              const r = g.target > 0 ? g.saved / g.target : 0;
              const left = Math.max(0, g.target - g.saved);
              const monthsLeft = g.due ? Math.max(1, Math.ceil(daysBetween(today, g.due) / 30.4)) : null;
              return (
                <li key={g.id}>
                  <button type="button" className="row goal-card" style={{ gridTemplateColumns: "74px minmax(0,1fr)" }} onClick={() => openSheet({ kind: "goal", item: g })} aria-label={`${g.name}. Edit`}>
                    <Ring ratio={r} label={`${g.name} ${Math.round(r * 100)}% saved`} color={r >= 1 ? "#5eead4" : "#c6f45e"} />
                    <span style={{ minWidth: 0, display: "grid", gap: 3 }}>
                      <span className="title"><span>{g.name}</span>{r >= 1 && <span className="badge">Reached</span>}</span>
                      <span className="num" style={{ fontWeight: 600 }}>{fmtIn(g.saved, g.currency, cur, rates, { smart: true })} <span className="dim">of {fmtIn(g.target, g.currency, cur, rates, { smart: true })}</span></span>
                      <span className="sub">
                        {g.due ? <><CalendarDays size={12} style={{ display: "inline", verticalAlign: -1 }} /> {shortDate(g.due)}</> : "No date"}
                        {left > 0 && monthsLeft ? ` · ${fmtIn(left / monthsLeft, g.currency, cur, rates, { smart: true })}/month to get there` : ""}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : <Empty icon={<Target />} title="No goals yet" body="An emergency fund, a trip, a laptop: set a target and track it here." action={<button className="btn primary small" onClick={() => openSheet({ kind: "goal" })}><Plus size={16} />Add a goal</button>} />}
      </section>
    </div>
  );
}
