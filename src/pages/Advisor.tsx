import { useEffect, useMemo, useState } from "react";
import { Sparkles, Lightbulb, RotateCcw, Check, Lock } from "lucide-react";
import { useApp } from "../state";
import { allocation, analyse, health, projection, recommendations, savedSoFar, bucketOf } from "../lib/advisor";
import { fmt } from "../lib/money";
import { monthLabel } from "../lib/dates";
import { newId } from "../lib/id";
import { Ring } from "../components/charts";
import { CatIcon, Empty, Progress } from "../components/ui";
import type { Split } from "../lib/types";

const PRESETS: { name: string; split: Split }[] = [
  { name: "50/30/20", split: { needs: 50, wants: 30, savings: 20 } },
  { name: "60/20/20", split: { needs: 60, wants: 20, savings: 20 } },
  { name: "40/20/40", split: { needs: 40, wants: 20, savings: 40 } },
];

export function Advisor() {
  const { book, month, cur, rates, today, update } = useApp();
  const b = book!;
  const a = useMemo(() => analyse(b, month, cur, rates), [b, month, cur, rates]);
  const h = useMemo(() => health(b, a, today, cur, rates), [b, a, today, cur, rates]);
  const recs = useMemo(() => recommendations(b, a, today, cur, rates), [b, a, today, cur, rates]);
  const salary = b.recurring.find((r) => r.active && r.type === "income");
  const pay = salary && salary.currency === cur ? salary.amount : a.income;
  const al = allocation(a, pay);
  const saved = savedSoFar(b, today, cur, rates);
  const proj = projection(saved.total, a.savings, a.needs, [6, 12, 24]);
  const money = (v: number) => fmt(v, cur, { smart: true });

  // What-if planner
  const [over, setOver] = useState<Record<string, number>>({});
  const [saveOver, setSaveOver] = useState<number | null>(null);
  useEffect(() => { setOver({}); setSaveOver(null); }, [month, cur]);
  const wa = useMemo(() => analyse(b, month, cur, rates, over, saveOver ?? undefined), [b, month, cur, rates, over, saveOver]);
  const wh = useMemo(() => health(b, wa, today, cur, rates), [b, wa, today, cur, rates]);
  const changed = Object.keys(over).length > 0 || saveOver != null;

  const [custom, setCustom] = useState<Split>(b.settings.split);
  useEffect(() => setCustom(b.settings.split), [b.settings.split]);
  const sum = custom.needs + custom.wants + custom.savings;
  const setSplit = (s: Split, msg: string) => update((bk) => ({ ...bk, settings: { ...bk.settings, split: s } }), msg);

  if (a.income <= 0 && !a.cats.length) {
    return <div className="card"><Empty icon={<Sparkles />} title={`Nothing to analyse in ${monthLabel(month)}`} body="Log income and spending for this month and the advisor will work out a plan." /></div>;
  }

  const applyBudgets = () => {
    update((bk) => {
      const budgets = [...bk.budgets];
      for (const c of wa.cats) {
        const limit = Math.ceil(c.total / 10) * 10;
        if (limit <= 0) continue;
        const i = budgets.findIndex((x) => x.category === c.category);
        if (i >= 0) budgets[i] = { ...budgets[i], limit, currency: cur };
        else budgets.push({ id: newId("b"), category: c.category, limit, currency: cur });
      }
      return { ...bk, budgets };
    }, `Budgets set for ${wa.cats.length} categories`, true);
  };

  const rows: { key: keyof Split; label: string; color: string; value: number }[] = [
    { key: "needs", label: "Needs", color: "#34d399", value: a.needs },
    { key: "wants", label: "Wants", color: "#a78bfa", value: a.wants },
    { key: "savings", label: "Savings", color: "#5eead4", value: a.savings },
  ];

  return (
    <div className="grid stagger">
      <div className="banner"><Lock size={18} /><div>Worked out on this device from your own entries. Nothing is sent anywhere.</div></div>
      <div className="two-col">
        <section className="card" aria-labelledby="hs-h">
          <div className="score">
            <Ring ratio={h.score / 100} size={104} label={`Money health score ${h.score} out of 100`} text={`${h.score}`} color={h.score >= 70 ? "#c6f45e" : h.score >= 50 ? "#fbbf24" : "#ff6b6b"} />
            <div>
              <div className="eyebrow">Money health · {monthLabel(month)}</div>
              <h3 id="hs-h">{h.grade}</h3>
              <p className="muted" style={{ margin: "4px 0 0", fontSize: 13 }}>Score out of 100 from five checks.</p>
            </div>
          </div>
          <ul className="parts">
            {h.parts.map((p) => (
              <li key={p.label}>
                <div className="top"><span>{p.label}</span><span className="num">{p.points}/{p.max}</span></div>
                <Progress ratio={p.points / p.max} level={p.points / p.max >= 0.75 ? "good" : p.points / p.max >= 0.4 ? "warn" : "alert"} label={`${p.label} score`} />
                <p>{p.reason}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="card" aria-labelledby="sp-h">
          <div className="card-head"><h2 id="sp-h">Your split vs plan</h2><span className="badge soft">{a.target.needs}/{a.target.wants}/{a.target.savings}</span></div>
          <div className="split-bars">
            {rows.map((r) => (
              <div className="split-row" key={r.key}>
                <div className="top"><span><b>{r.label}</b> <span className="dim">target {a.target[r.key]}%</span></span><span className="num">{money(r.value)} · <b>{a.actual[r.key]}%</b></span></div>
                <div className="split-track"><span className="fill" style={{ width: `${Math.min(100, a.actual[r.key])}%`, background: r.color }} /><span className="mark" style={{ left: `${a.target[r.key]}%` }} title={`Target ${a.target[r.key]}%`} /></div>
              </div>
            ))}
            <p className="muted" style={{ margin: 0, fontSize: 13 }}>{a.unassigned >= 0 ? <>Not yet assigned: <b className="num">{money(a.unassigned)}</b></> : <>Over-assigned by <b className="num neg">{money(-a.unassigned)}</b></>}. Needs: {a.cats.filter((c) => c.bucket === "needs").map((c) => c.category).join(", ") || "none"}.</p>
          </div>
          <div className="field" style={{ marginTop: 16 }}>
            <span className="field-label">Plan</span>
            <div className="filter-row">
              {PRESETS.map((p) => {
                const on = p.split.needs === a.target.needs && p.split.wants === a.target.wants && p.split.savings === a.target.savings;
                return <button key={p.name} type="button" className="pill" aria-pressed={on} onClick={() => setSplit(p.split, `Plan set to ${p.name}`)}>{p.name}</button>;
              })}
            </div>
            <div className="split-edit" style={{ marginTop: 8 }}>
              {(["needs", "wants", "savings"] as const).map((k) => (
                <label className="field" key={k}><span style={{ textTransform: "capitalize" }}>{k} %</span><input inputMode="numeric" value={custom[k]} onChange={(e) => setCustom({ ...custom, [k]: Math.min(100, Number(e.target.value.replace(/\D/g, "")) || 0) })} /></label>
              ))}
            </div>
            <button type="button" className="btn secondary small" style={{ marginTop: 8 }} disabled={sum !== 100 || (custom.needs === a.target.needs && custom.wants === a.target.wants)} onClick={() => setSplit(custom, "Custom plan saved")}>
              {sum === 100 ? "Save custom plan" : `Adds up to ${sum}%, needs 100%`}
            </button>
          </div>
        </section>
      </div>

      <section className="card" aria-labelledby="rc-h">
        <div className="card-head"><h2 id="rc-h"><Lightbulb size={16} style={{ display: "inline", verticalAlign: -3, marginRight: 6 }} />Recommendations</h2><span className="dim" style={{ fontSize: 12.5 }}>Biggest impact first</span></div>
        {recs.length ? (
          <ol className="recs">
            {recs.map((r) => (
              <li key={r.id}><b>{r.title}</b><p>{r.body}</p>{r.yearly > 0 && <span className="badge gain">+{money(r.yearly)} a year</span>}</li>
            ))}
          </ol>
        ) : <p className="muted" style={{ margin: 0 }}>Nothing to change. Your month matches your plan.</p>}
      </section>

      <div className="two-col even">
        <section className="card" aria-labelledby="al-h">
          <div className="card-head"><h2 id="al-h">Ideal use of your {money(pay)} payday</h2></div>
          <div className="alloc">
            {rows.map((r) => {
              const ideal = al[r.key];
              const diff = r.value - ideal;
              return (
                <div key={r.key}>
                  <div className="l">{r.label} · {a.target[r.key]}%</div>
                  <div className="v num">{money(ideal)}</div>
                  <div className={`d num ${r.key === "savings" ? (diff >= 0 ? "pos" : "neg") : diff <= 0 ? "pos" : "neg"}`}>now {money(r.value)}</div>
                </div>
              );
            })}
          </div>
          <p className="muted" style={{ margin: "12px 0 0", fontSize: 13 }}>
            Fixed needs this month are {money(al.fixedNeeds)}, so {al.needsRoom >= 0 ? <>you have {money(al.needsRoom)} of room inside needs</> : <>needs run {money(-al.needsRoom)} over the plan</>}. {a.savings > al.savings ? <>You already save {money(a.savings - al.savings)} more than the plan asks. Keep it: on payday move savings first, then spend from what's left.</> : <>Pay yourself first: move {money(al.savings)} to savings on payday, then spend from what's left.</>}
          </p>
        </section>
        <section className="card" aria-labelledby="pj-h">
          <div className="card-head"><h2 id="pj-h">Savings outlook</h2><span className="dim" style={{ fontSize: 12.5 }}>at {money(a.savings)}/month</span></div>
          <table className="proj">
            <thead><tr><th>In</th><th>Total saved</th><th>Covers</th></tr></thead>
            <tbody>
              <tr><td>Today</td><td className="num">{money(saved.total)}</td><td>{a.needs > 0 ? `${(saved.total / a.needs).toFixed(1)} mo` : "—"}</td></tr>
              {proj.map((p) => <tr key={p.months}><td>{p.months} months</td><td className="num">{money(p.total)}</td><td>{p.cover != null ? `${p.cover.toFixed(1)} mo` : "—"}</td></tr>)}
            </tbody>
          </table>
          <p className="muted" style={{ margin: "12px 0 0", fontSize: 13 }}>“Covers” is how many months of essential costs ({money(a.needs)}/month) the savings would pay for. Emergency fund so far: {money(saved.emergency)}.</p>
        </section>
      </div>

      <section className="card" aria-labelledby="wi-h">
        <div className="card-head"><h2 id="wi-h">What-if planner</h2>{changed && <button className="link" onClick={() => { setOver({}); setSaveOver(null); }}><RotateCcw size={13} style={{ display: "inline", verticalAlign: -2 }} /> Reset</button>}</div>
        <p className="muted" style={{ margin: "0 0 14px", fontSize: 13 }}>Drag to try a different month. Nothing changes until you apply it.</p>
        <div className="whatif">
          {a.cats.map((c) => {
            const v = over[c.category] ?? c.total;
            const max = Math.max(50, Math.ceil((c.total * 2) / 50) * 50);
            return (
              <div className="slider-row" key={c.category}>
                <div className="top"><span><CatIcon category={c.category} size={22} />{c.category} <span className="dim">· {bucketOf(c.category)}</span></span><span className="num">{money(v)}{v !== c.total && <span className={v < c.total ? "pos" : "neg"}> ({v < c.total ? "−" : "+"}{money(Math.abs(v - c.total))})</span>}</span></div>
                <input type="range" min={0} max={max} step={10} value={v} aria-label={`${c.category} amount`} style={{ ["--p" as string]: `${(v / max) * 100}%` }} onChange={(e) => setOver({ ...over, [c.category]: Number(e.target.value) })} />
              </div>
            );
          })}
          {a.income > 0 && (() => {
            const v = saveOver ?? a.savings;
            const max = Math.max(100, Math.ceil(a.income / 50) * 50);
            return (
              <div className="slider-row">
                <div className="top"><span><CatIcon category="Savings" size={22} />Savings</span><span className="num">{money(v)}</span></div>
                <input type="range" min={0} max={max} step={50} value={v} aria-label="Savings amount" style={{ ["--p" as string]: `${(v / max) * 100}%` }} onChange={(e) => setSaveOver(Number(e.target.value))} />
              </div>
            );
          })()}
          <div className="whatif-sum" aria-live="polite">
            <div><div className="v num">{money(wa.needs + wa.wants)}</div><div className="l">spending</div></div>
            <div><div className={`v num ${wa.unassigned < 0 ? "neg" : ""}`}>{money(wa.unassigned)}</div><div className="l">left over</div></div>
            <div><div className="v num">{wh.score}<span className="dim" style={{ fontSize: 12 }}> /100</span></div><div className="l">health {wh.score !== h.score ? `(${wh.score > h.score ? "+" : ""}${wh.score - h.score})` : ""}</div></div>
          </div>
          <button type="button" className="btn primary" onClick={applyBudgets}><Check size={17} />Apply as monthly budgets</button>
        </div>
      </section>
    </div>
  );
}
