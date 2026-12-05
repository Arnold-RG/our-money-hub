import { useMemo, type ReactNode } from "react";
import { ArrowDownLeft, ArrowUpRight, PiggyBank, Receipt, Sparkles, CalendarClock, Gauge } from "lucide-react";
import { useApp } from "../state";
import { budgetProgress, byCategory, cashFlow, inMonth, nextCharge, totals } from "../lib/calc";
import { insights, spendingMeter, budgetLevel, pct, categoryShares } from "../lib/insights";
import { daysBetween, nextOnDay, shortDate, monthLabel, monthKey } from "../lib/dates";
import { fmt, fmtIn } from "../lib/money";
import { CashFlowChart, Donut, PaceMeter } from "../components/charts";
import { Empty, Money, Progress } from "../components/ui";
import { categoryColor as catColor } from "../lib/categories";
import { AlertBanner, EntryRow, InsightList } from "./common";
import { go } from "../router";

export function Overview() {
  const { book, month, setMonth, cur, rates, today, openSheet } = useApp();
  const b = book!;
  const entries = useMemo(() => inMonth(b.entries, month), [b, month]);
  const t = useMemo(() => totals(entries, cur, rates), [entries, cur, rates]);
  const flow = useMemo(() => cashFlow(b, month, 6, cur, rates), [b, month, cur, rates]);
  const cats = useMemo(() => byCategory(entries, "expense", cur, rates), [entries, cur, rates]);
  const shares = useMemo(() => categoryShares(b, month, cur, rates), [b, month, cur, rates]);
  const meter = useMemo(() => spendingMeter(b, month, today, cur, rates), [b, month, today, cur, rates]);
  const ins = useMemo(() => insights(b, month, today, cur, rates), [b, month, today, cur, rates]);
  const budgets = budgetProgress(b, month, rates).sort((x, y) => y.ratio - x.ratio).slice(0, 4);

  const salary = b.recurring.find((r) => r.active && r.type === "income");
  const payday = nextOnDay(today, salary?.day ?? b.settings.payday);
  const days = daysBetween(today, payday);
  const upcoming = b.subscriptions.map((s) => ({ s, date: nextCharge(s, today) })).sort((x, y) => x.date.localeCompare(y.date)).slice(0, 3);
  const recent = entries.slice(0, 4);
  const isNow = month === monthKey(today);

  if (!b.entries.length) {
    return (
      <div className="card">
        <Empty icon={<Sparkles />} title="Your book is ready" body="Add your pay and your first expenses. Everything stays on this device." action={<button className="btn primary" onClick={() => openSheet({ kind: "entry", preset: { type: "income", category: "Salary" } })}>Add your income</button>} />
      </div>
    );
  }

  const seg = (v: number) => (t.income > 0 ? `${Math.max(0, Math.min(1, v / t.income)) * 100}%` : "0%");
  const levelLabel = meter.level === "good" ? "On track" : meter.level === "alert" ? "Over pace" : "Watch it";
  const levelStyle = meter.level === "alert" ? { color: "var(--danger)" } : meter.level === "warn" ? { color: "var(--warn)" } : undefined;
  return (
    <div className="grid stagger">
      <AlertBanner items={ins} onOpen={() => document.getElementById("insights")?.scrollIntoView({ behavior: "smooth", block: "start" })} />

      <section className="card hero" aria-label="This month">
        <div className="hero-top">
          <div style={{ minWidth: 0 }}>
            <div className="eyebrow">Left to spend · {monthLabel(month)}</div>
            <div className={`hero-amount num ${t.left < 0 ? "neg" : ""}`}><Money value={t.left} cur={cur} animate /></div>
            <div className="hero-sub">{t.income > 0 ? <>You've spent {pct(t.spent / t.income)} of your <span className="num">{fmt(t.income, cur, { smart: true })}</span> income</> : "Add your income to see how much is left"}</div>
          </div>
          <span className="payday" title={`Next payday ${shortDate(payday)}`}>
            <span className="dot">{days}</span>{days === 0 ? "Payday today" : `day${days === 1 ? "" : "s"} to payday`}
          </span>
        </div>
        <div className="hero-meter" aria-hidden="true">
          <span style={{ width: seg(t.spent), background: "linear-gradient(180deg,#ffc2b6,var(--expense) 55%,#e0705e)" }} />
          <span style={{ width: seg(t.saved), background: "linear-gradient(180deg,#a2fbee,var(--saving) 55%,#2fbfab)", animationDelay: "0.1s" }} />
          <span style={{ width: seg(Math.max(0, t.left)), background: "linear-gradient(180deg,#e6ff9e,var(--lime) 55%,#a6dc3a)", animationDelay: "0.2s" }} />
        </div>
        <div className="legend">
          <span><i style={{ background: "var(--expense)" }} />Spent {pct(t.income ? t.spent / t.income : null)}</span>
          <span><i style={{ background: "var(--saving)" }} />Saved {pct(t.savingsRate)}</span>
          <span><i style={{ background: "var(--lime)" }} />Left {pct(t.income ? Math.max(0, t.left) / t.income : null)}</span>
        </div>
      </section>

      <section className="kpis" aria-label={`Key numbers in ${cur}`}>
        <Kpi icon={<ArrowDownLeft size={15} />} color="var(--income)" label="Income" value={<Money value={t.income} cur={cur} bare animate />} foot={salary ? `on the ${ord(salary.day)}` : cur} />
        <Kpi icon={<ArrowUpRight size={15} />} color="var(--expense)" label="Spent" value={<Money value={t.spent} cur={cur} bare animate />} foot={`${pct(t.income ? t.spent / t.income : null)} of income`} />
        <Kpi icon={<PiggyBank size={15} />} color="var(--saving)" label="Saved" value={<Money value={t.saved} cur={cur} bare animate />} foot={`rate ${pct(t.savingsRate)}`} />
      </section>

      <div className="two-col">
        <section className="card" aria-labelledby="pace-h">
          <div className="card-head"><h2 id="pace-h"><Gauge size={18} />Spending meter</h2><span className="badge" style={levelStyle}>{levelLabel}</span></div>
          {meter.used == null ? <p className="muted" style={{ margin: 0 }}>Log income for this month to see your pace.</p> : (
            <>
              <PaceMeter used={meter.used} planned={meter.plannedUsed ?? 0} elapsed={meter.cycle.elapsed} level={meter.level} />
              <p className="muted" style={{ margin: "16px 0 0", fontSize: 14 }}>
                <span className="num">{fmt(meter.spentToDate, cur, { smart: true })}</span> of <span className="num">{fmt(meter.spendable, cur, { smart: true })}</span> spendable (income minus savings).
                {meter.planned > meter.spentToDate && <> Planned so far: {pct(meter.plannedUsed)}.</>}
                {isNow && <> Pay cycle {shortDate(meter.cycle.start).replace(/ \d{4}$/, "")} → {shortDate(meter.cycle.end).replace(/ \d{4}$/, "")}, {meter.cycle.daysLeft} days left.</>}
              </p>
            </>
          )}
        </section>
        <section className="card" id="insights" aria-labelledby="ins-h">
          <div className="card-head"><h2 id="ins-h">Insights</h2><button className="link" onClick={() => go("advisor")}>Open advisor</button></div>
          {ins.length ? <InsightList items={ins} limit={3} /> : <p className="muted" style={{ margin: 0 }}>Nothing to flag this month.</p>}
        </section>
      </div>

      <div className="two-col">
        <section className="card" aria-labelledby="cf-h">
          <div className="card-head"><h2 id="cf-h">Cash flow</h2><span className="legend" style={{ marginTop: 0, gap: "4px 12px" }}><span><i style={{ background: "#b8f06a" }} />In</span><span><i style={{ background: "#ff9b8a" }} />Out</span><span><i style={{ background: "#5eead4" }} />Saved</span></span></div>
          <CashFlowChart data={flow} cur={cur} onPick={setMonth} />
        </section>
        <section className="card" aria-labelledby="cat-h">
          <div className="card-head"><h2 id="cat-h">Share of income</h2><button className="link" onClick={() => go("transactions")}>Entries</button></div>
          {cats.length ? (
            <div className="donut-wrap">
              <Donut items={cats} total={t.spent} cur={cur} />
              <ul className="cat-list">
                {shares.slice(0, 5).map((c) => (
                  <li key={c.category}><i style={{ background: catColor(c.category) }} /><span>{c.category}</span><b className="num">{pct(c.ofIncome)}</b></li>
                ))}
              </ul>
            </div>
          ) : <p className="muted" style={{ margin: 0 }}>No spending logged this month.</p>}
        </section>
      </div>

      <div className="two-col even">
        <section className="card" aria-labelledby="bud-h">
          <div className="card-head"><h2 id="bud-h">Budgets</h2><button className="link" onClick={() => go("budgets")}>Manage</button></div>
          {budgets.length ? budgets.slice(0, 3).map((p) => (
            <div className="budget-row" key={p.budget.id}>
              <div className="top"><b>{p.budget.category}</b><span className="num">{fmtIn(p.used, p.budget.currency, cur, rates, { smart: true })} / {fmtIn(p.budget.limit, p.budget.currency, cur, rates, { smart: true })}</span></div>
              <Progress ratio={p.ratio} level={budgetLevel(p.ratio, b)} label={`${p.budget.category} budget used`} />
            </div>
          )) : <p className="muted" style={{ margin: 0 }}>No budgets yet. <button className="link" style={{ background: "none", border: 0, color: "var(--lime)", fontWeight: 700, padding: 0, font: "inherit" }} onClick={() => go("advisor")}>Let the advisor suggest some</button>.</p>}
        </section>
        <section className="card" aria-labelledby="up-h">
          <div className="card-head"><h2 id="up-h">Coming up</h2><button className="link" onClick={() => go("subscriptions")}>Subscriptions</button></div>
          <ul className="list">
            <li className="row">
              <span className="cat-ico" style={{ color: "var(--lime)" }}><CalendarClock size={20} /></span>
              <span style={{ minWidth: 0 }}><span className="title">Payday{salary ? ` · ${salary.label}` : ""}</span><span className="sub">{shortDate(payday)} · in {days} day{days === 1 ? "" : "s"}</span></span>
              <span className="amt num pos">{salary ? fmtIn(salary.amount, salary.currency, cur, rates, { smart: true, sign: true }) : ""}</span>
            </li>
            {upcoming.slice(0, 2).map(({ s, date }) => (
              <li className="row" key={s.id}>
                <span className="cat-ico" style={{ color: "#b9a6ff" }}><Receipt size={20} /></span>
                <span style={{ minWidth: 0 }}><span className="title">{s.name}</span><span className="sub">{shortDate(date)} · {s.cycle}</span></span>
                <span className="amt num">{fmtIn(-s.amount, s.currency, cur, rates, { smart: true })}{s.cycle === "yearly" ? <small>{fmtIn(s.amount / 12, s.currency, cur, rates, { smart: true })}/mo</small> : null}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="card" aria-labelledby="rec-h">
        <div className="card-head"><h2 id="rec-h">Latest entries</h2><button className="link" onClick={() => go("transactions")}>See all {entries.length}</button></div>
        {recent.length ? <ul className="list">{recent.map((e) => <EntryRow key={e.id} e={e} showDate />)}</ul> : <p className="muted" style={{ margin: 0 }}>Nothing logged in {monthLabel(month)}.</p>}
      </section>
    </div>
  );
}

function ord(n: number) {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

function Kpi({ icon, color, label, value, foot }: { icon: ReactNode; color: string; label: string; value: ReactNode; foot: string }) {
  return (
    <div className="kpi">
      <div className="label"><span className="kpi-ico" style={{ color }}>{icon}</span><span>{label}</span></div>
      <div className="value">{value}</div>
      <div className="foot">{foot}</div>
    </div>
  );
}
