import { Repeat } from "lucide-react";
import { CatIcon, LevelIcon } from "../components/ui";
import { fmt } from "../lib/money";
import { shortDate } from "../lib/dates";
import type { Entry } from "../lib/types";
import type { Insight } from "../lib/insights";
import { useApp } from "../state";

export function EntryRow({ e, showDate = false }: { e: Entry; showDate?: boolean }) {
  const { openSheet, cur, rates } = useApp();
  const sign = e.type === "income" ? 1 : -1;
  const cls = e.type === "income" ? "pos" : e.type === "saving" ? "sav" : "neg";
  const conv = e.currency !== cur && rates[e.currency] != null;
  return (
    <li>
      <button type="button" className="row" onClick={() => openSheet({ kind: "entry", entry: e })} aria-label={`${e.label}, ${fmt(e.amount, e.currency)}, ${shortDate(e.date)}. Edit`}>
        <CatIcon category={e.category} />
        <span style={{ minWidth: 0 }}>
          <span className="title"><span>{e.label}</span>{e.recurringId && <Repeat size={13} className="dim" aria-label="Repeats monthly" />}</span>
          <span className="sub">{showDate ? `${shortDate(e.date)} · ` : ""}{e.category}{e.account ? ` · ${e.account}` : ""}</span>
        </span>
        <span className={`amt num ${cls}`}>
          {fmt(sign * e.amount, e.currency, { smart: true, sign: true })}
          {conv && <small>{e.type === "saving" ? "saved" : ""}</small>}
        </span>
      </button>
    </li>
  );
}

export function InsightList({ items, limit }: { items: Insight[]; limit?: number }) {
  const shown = limit ? items.slice(0, limit) : items;
  return (
    <ul className="insights">
      {shown.map((i) => (
        <li key={i.id} className={`insight ${i.level}`}>
          <span className={`lv lv-${i.level}`}><LevelIcon level={i.level} /></span>
          <div><b>{i.title}</b>{i.body && <p>{i.body}</p>}</div>
        </li>
      ))}
    </ul>
  );
}

export function AlertBanner({ items, onOpen }: { items: Insight[]; onOpen?: () => void }) {
  const hot = items.filter((i) => i.level === "alert" || i.level === "warn");
  if (!hot.length) return null;
  const top = hot[0];
  return (
    <div className={`alert-banner ${top.level}`} role="status">
      <span className={`lv lv-${top.level}`}><LevelIcon level={top.level} size={18} /></span>
      <div>
        <b>{top.title}</b>
        <small>{hot.length > 1 ? `${hot.length - 1} more alert${hot.length > 2 ? "s" : ""} below` : top.body}</small>
      </div>
      {onOpen && <button type="button" className="btn small secondary" onClick={onOpen}>View</button>}
    </div>
  );
}
