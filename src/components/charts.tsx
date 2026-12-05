import { useState } from "react";
import { categoryColor } from "../lib/categories";
import { fmt } from "../lib/money";
import { monthLabel, monthShort } from "../lib/dates";
import type { Currency } from "../lib/types";

export function CashFlowChart({ data, cur, onPick }: { data: { key: string; income: number; spent: number; saved: number }[]; cur: Currency; onPick?: (k: string) => void }) {
  const [active, setActive] = useState(data.length - 1);
  const W = 340, H = 168, pad = 22, base = H - 22;
  const max = Math.max(1, ...data.flatMap((d) => [d.income, d.spent + d.saved]));
  const step = (W - pad) / data.length;
  const bw = Math.min(16, step / 3.4);
  const y = (v: number) => base - (v / max) * (base - 10);
  const a = data[active];
  return (
    <div>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Cash flow for the last ${data.length} months`}>
        {[0.25, 0.5, 0.75, 1].map((g) => (
          <line key={g} className="grid-line" x1={pad} x2={W} y1={y(max * g)} y2={y(max * g)} />
        ))}
        {data.map((d, i) => {
          const x = pad + i * step + step / 2;
          return (
            <g key={d.key} className={i === active ? "active" : ""}>
              <rect className="bar" x={x - bw - 2} y={y(d.income)} width={bw} height={Math.max(0, base - y(d.income))} rx={4} fill="#b8f06a" opacity={i === active ? 1 : 0.55} style={{ animationDelay: `${i * 50}ms` }} />
              <rect className="bar" x={x + 2} y={y(d.spent)} width={bw} height={Math.max(0, base - y(d.spent))} rx={4} fill="#ff9b8a" opacity={i === active ? 1 : 0.5} style={{ animationDelay: `${i * 50 + 25}ms` }} />
              <rect className="bar" x={x + 2} y={y(d.spent + d.saved)} width={bw} height={Math.max(0, y(d.spent) - y(d.spent + d.saved))} rx={4} fill="#5eead4" opacity={i === active ? 1 : 0.5} style={{ animationDelay: `${i * 50 + 25}ms` }} />
              <text x={x} y={H - 5} textAnchor="middle" style={i === active ? { fill: "#eaf6ee", fontWeight: 600 } : undefined}>{monthShort(d.key)}</text>
              <rect className="hit" x={x - step / 2} y={0} width={step} height={H} onMouseEnter={() => setActive(i)} onClick={() => { setActive(i); onPick?.(d.key); }}>
                <title>{monthLabel(d.key)}</title>
              </rect>
            </g>
          );
        })}
      </svg>
      {a && (
        <div className="chart-tip" aria-live="polite">
          <span className="dim">{monthLabel(a.key)}</span>
          <span><i className="dotk" /> In <b className="num pos">{fmt(a.income, cur, { smart: true })}</b></span>
          <span>Out <b className="num neg">{fmt(a.spent, cur, { smart: true })}</b></span>
          <span>Saved <b className="num sav">{fmt(a.saved, cur, { smart: true })}</b></span>
        </div>
      )}
    </div>
  );
}

export function Donut({ items, total, cur, size = 132, centerLabel = "spent" }: { items: { category: string; total: number }[]; total: number; cur: Currency; size?: number; centerLabel?: string }) {
  const r = 52, c = 2 * Math.PI * r;
  let acc = 0;
  const gap = items.length > 1 ? 2.5 : 0;
  return (
    <svg viewBox="0 0 132 132" width={size} height={size} role="img" aria-label="Spending by category">
      <circle cx="66" cy="66" r={r} fill="none" stroke="rgba(0,0,0,0.3)" strokeWidth="14" />
      {items.map((it, i) => {
        const len = total > 0 ? (it.total / total) * c : 0;
        const dash = Math.max(0, len - gap);
        const el = (
          <circle key={it.category} className="seg" cx="66" cy="66" r={r} fill="none" stroke={categoryColor(it.category)} strokeWidth="14"
            strokeDasharray={`${dash} ${c - dash}`} strokeDashoffset={-acc} transform="rotate(-90 66 66)" strokeLinecap="butt"
            style={{ animationDelay: `${i * 60}ms` }} />
        );
        acc += len;
        return el;
      })}
      <text x="66" y="62" textAnchor="middle" className="num" style={{ fill: "#eaf6ee", fontSize: 15, fontWeight: 600 }}>{fmt(total, cur, { smart: true, compact: true }).replace(/\.\d+$/, "")}</text>
      <text x="66" y="80" textAnchor="middle" className="donut-center">{centerLabel}</text>
    </svg>
  );
}

export function Ring({ ratio, size = 74, label, color = "#c6f45e", text }: { ratio: number; size?: number; label: string; color?: string; text?: string }) {
  const r = 30, c = 2 * Math.PI * r;
  const k = Math.max(0, Math.min(1, ratio));
  return (
    <svg className="ring" viewBox="0 0 74 74" width={size} height={size} role="img" aria-label={label}>
      <circle cx="37" cy="37" r={r} fill="none" stroke="rgba(0,0,0,0.35)" strokeWidth="7" />
      <circle className="val" cx="37" cy="37" r={r} fill="none" stroke={color} strokeWidth="7" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - k)} transform="rotate(-90 37 37)" />
      <text x="37" y="42" textAnchor="middle">{text ?? `${Math.round(ratio * 100)}%`}</text>
    </svg>
  );
}

/** Two bars: share of spendable money used vs share of the pay cycle gone. */
export function PaceMeter({ used, planned, elapsed, level }: { used: number; planned: number; elapsed: number; level: "good" | "info" | "warn" | "alert" }) {
  const col = level === "alert" ? "#ff6b6b" : level === "warn" ? "#fbbf24" : "#c6f45e";
  const w = (x: number) => `${Math.max(0, Math.min(1, x)) * 100}%`;
  return (
    <div className="pace">
      <div className="pace-row">
        <span>Spent</span>
        <div className="pace-track" role="progressbar" aria-label="Share of spendable money used" aria-valuenow={Math.round(used * 100)} aria-valuemin={0} aria-valuemax={100}>
          <span className="pace-planned" style={{ width: w(planned) }} />
          <span className="pace-fill" style={{ width: w(used), background: col }} />
        </div>
        <b className="num">{Math.round(used * 100)}%</b>
      </div>
      <div className="pace-row">
        <span>Cycle</span>
        <div className="pace-track" role="progressbar" aria-label="Share of the pay cycle gone" aria-valuenow={Math.round(elapsed * 100)} aria-valuemin={0} aria-valuemax={100}>
          <span className="pace-fill" style={{ width: w(elapsed), background: "rgba(232,245,236,0.55)" }} />
        </div>
        <b className="num">{Math.round(elapsed * 100)}%</b>
      </div>
    </div>
  );
}
