import { useRef, useState, type ChangeEvent } from "react";
import { Lock, Download, Upload, RefreshCw, Plus, Repeat, Bell, History, Trash2 } from "lucide-react";
import { useApp } from "../state";
import { CURRENCIES, fmt, fmtIn } from "../lib/money";
import { emptyBook, exportJson, importJson, LEGACY_BACKUP_KEY, migrateLegacy, DEFAULT_THRESHOLDS, STORE_KEY } from "../lib/store";
import { shortDate, today as todayIso } from "../lib/dates";
import { Switch } from "../components/ui";
import type { Thresholds } from "../lib/types";

const THR: { key: keyof Thresholds; label: string; help: string }[] = [
  { key: "budgetWarn", label: "Budget heads-up at", help: "% of a category budget" },
  { key: "budgetAlert", label: "Budget alert at", help: "% of a category budget" },
  { key: "spendWarn", label: "Spending warning at", help: "% of income spent" },
  { key: "paceMargin", label: "Pace margin", help: "points ahead of the pay cycle" },
  { key: "housing", label: "Housing guideline", help: "% of income" },
  { key: "subscriptions", label: "Subscriptions guideline", help: "% of income" },
  { key: "food", label: "Food guideline", help: "% of income" },
  { key: "transport", label: "Transport guideline", help: "% of income" },
  { key: "savingsMin", label: "Savings target", help: "% of income, minimum" },
];

export function Settings() {
  const { book, update, replace, fx, refreshFx, openSheet, toast, cur, rates } = useApp();
  const b = book!;
  const file = useRef<HTMLInputElement>(null);
  const [armErase, setArmErase] = useState(false);
  const [busy, setBusy] = useState(false);
  const legacy = (() => { try { return localStorage.getItem(LEGACY_BACKUP_KEY); } catch { return null; } })();
  const notifSupported = typeof window !== "undefined" && "Notification" in window;

  const download = () => {
    const blob = new Blob([exportJson(b)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `our-money-hub-backup-${todayIso()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast("Backup downloaded");
  };

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    try {
      const next = importJson(await f.text(), todayIso());
      if (!window.confirm(`Replace what's on this device with the backup (${next.entries.length} entries, ${next.subscriptions.length} subscriptions)? A copy of the current data is kept on this device.`)) return;
      try { localStorage.setItem("omh-v2-before-import", localStorage.getItem(STORE_KEY) ?? ""); } catch { /* ignore */ }
      replace(next, "Backup restored");
    } catch (err) {
      toast(err instanceof Error ? err.message : "That file could not be read.");
    }
  };

  const restoreLegacy = () => {
    if (!legacy) return;
    if (!window.confirm("Rebuild your book from the data saved by the previous version of the app? Your current entries are replaced (a copy is kept on this device).")) return;
    try {
      const raw = JSON.parse(JSON.parse(legacy).raw);
      try { localStorage.setItem("omh-v2-before-import", localStorage.getItem(STORE_KEY) ?? ""); } catch { /* ignore */ }
      replace(migrateLegacy(raw, null, todayIso()), "Previous data restored");
    } catch {
      toast("The saved copy could not be read.");
    }
  };

  const setNotify = async (on: boolean) => {
    if (on && notifSupported && Notification.permission !== "granted") {
      const p = await Notification.requestPermission();
      if (p !== "granted") {
        toast("Notifications are blocked for this site in your browser settings.");
        return;
      }
    }
    update((bk) => ({ ...bk, settings: { ...bk.settings, notify: on } }), on ? "Alerts will also show as notifications" : "Notifications off");
  };

  const setThr = (k: keyof Thresholds, v: string) => {
    const n = Math.max(0, Math.min(200, Number(v.replace(/\D/g, "")) || 0));
    update((bk) => ({ ...bk, settings: { ...bk.settings, thresholds: { ...bk.settings.thresholds, [k]: n } } }));
  };

  return (
    <div className="grid stagger">
      <div className="banner"><Lock size={18} /><div><b>Your data stays private on this device.</b> No account, no server, no tracking. Back it up below so you never lose it.</div></div>

      <div className="two-col even">
        <section className="card" aria-labelledby="cur-h">
          <div className="card-head"><h2 id="cur-h">Currency</h2><button className="link" onClick={() => { setBusy(true); refreshFx(); setTimeout(() => setBusy(false), 1200); }}><RefreshCw size={13} style={{ display: "inline", verticalAlign: -2 }} className={busy ? "spin" : ""} /> Refresh rates</button></div>
          <div className="cur-grid" role="group" aria-label="Show totals in">
            {CURRENCIES.map((c) => <button key={c} type="button" aria-pressed={b.settings.displayCurrency === c} onClick={() => update((bk) => ({ ...bk, settings: { ...bk.settings, displayCurrency: c } }), `Showing totals in ${c}`)}>{c}</button>)}
          </div>
          <table className="fx-table" style={{ marginTop: 12 }}>
            <tbody>
              {CURRENCIES.filter((c) => c !== "PLN").map((c) => <tr key={c}><td>1 PLN</td><td className="num">{fx?.rates[c] ? fmt(fx.rates[c]!, c) : "…"}</td></tr>)}
            </tbody>
          </table>
          <p className="dim" style={{ fontSize: 12, margin: "10px 0 0" }}>{fx ? `${fx.status === "live" || fx.status === "cached" ? "Live" : fx.status === "partial" ? "Live (RWF from saved rate)" : "Saved"} rates from ${fx.source}, ${shortDate(fx.asOf.slice(0, 10))}.` : "Loading rates…"}</p>
        </section>

        <section className="card" aria-labelledby="rr-h">
          <div className="card-head"><h2 id="rr-h">Payday & repeating entries</h2><button className="btn small secondary" onClick={() => openSheet({ kind: "rule" })}><Plus size={15} />Add</button></div>
          {b.recurring.length ? (
            <ul className="list">
              {b.recurring.map((r) => (
                <li key={r.id}>
                  <button type="button" className="row" onClick={() => openSheet({ kind: "rule", item: r })} aria-label={`${r.label}. Edit`}>
                    <span className="cat-ico" style={{ color: r.type === "income" ? "var(--income)" : r.type === "saving" ? "var(--saving)" : "var(--expense)" }}><Repeat size={17} /></span>
                    <span style={{ minWidth: 0 }}><span className="title"><span>{r.label}</span>{!r.active && <span className="badge soft">Paused</span>}</span><span className="sub">Every month on day {r.day}</span></span>
                    <span className={`amt num ${r.type === "income" ? "pos" : r.type === "saving" ? "sav" : "neg"}`}>{fmtIn((r.type === "income" ? 1 : -1) * r.amount, r.currency, cur, rates, { smart: true, sign: true })}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className="muted" style={{ margin: 0 }}>Add your salary here and it's logged for you every payday.</p>}
        </section>
      </div>

      <section className="card" aria-labelledby="al-h">
        <div className="card-head"><h2 id="al-h"><Bell size={16} style={{ display: "inline", verticalAlign: -3, marginRight: 6 }} />Alerts & thresholds</h2><button className="link" onClick={() => update((bk) => ({ ...bk, settings: { ...bk.settings, thresholds: { ...DEFAULT_THRESHOLDS } } }), "Thresholds reset")}>Reset</button></div>
        <div className="thr-grid">
          {THR.map((t) => (
            <label className="field" key={t.key}>
              <span>{t.label}</span>
              <input inputMode="numeric" value={b.settings.thresholds[t.key]} onChange={(e) => setThr(t.key, e.target.value)} aria-describedby={`thr-${t.key}`} />
              <small id={`thr-${t.key}`} className="dim" style={{ fontSize: 11.5 }}>{t.help}</small>
            </label>
          ))}
        </div>
        <div className="switch-row" style={{ marginTop: 14 }}>
          <div><b>Phone notifications</b><small>{notifSupported ? "Shows alerts as notifications while the app is open. On iPhone, add the app to your Home Screen first." : "This browser doesn't support notifications. Alerts still show in the app."}</small></div>
          <Switch checked={b.settings.notify} onChange={setNotify} label="Phone notifications" />
        </div>
      </section>

      <section className="card" aria-labelledby="bk-h">
        <div className="card-head"><h2 id="bk-h">Backup</h2></div>
        <div className="settings-list">
          <div className="set-row"><div><b>Export a backup</b><small>{b.entries.length} entries, {b.subscriptions.length} subscriptions, {b.budgets.length} budgets as a JSON file</small></div><button className="btn small secondary" onClick={download}><Download size={15} />Export</button></div>
          <div className="set-row"><div><b>Import a backup</b><small>Replaces this device's data with a backup file</small></div><button className="btn small secondary" onClick={() => file.current?.click()}><Upload size={15} />Import</button><input ref={file} type="file" accept="application/json,.json" hidden onChange={onFile} /></div>
          {legacy && <div className="set-row"><div><b>Previous version's data</b><small>A copy saved when the app was rebuilt. You can restore from it any time.</small></div><button className="btn small secondary" onClick={restoreLegacy}><History size={15} />Restore</button></div>}
          {b.meta.migratedAt && <div className="set-row"><div><b>Moved from the previous version</b><small>{shortDate(b.meta.migratedAt.slice(0, 10))}{b.meta.migrationNotes?.length ? ` · ${b.meta.migrationNotes.join(" ")}` : ""}</small></div></div>}
          <div className="set-row">
            <div><b>Erase this device's book</b><small>{b.meta.sample ? "Removes the sample data so you can start your own." : "Export a backup first. The previous version's copy is kept."}</small></div>
            <button className="btn small danger" onClick={() => {
              if (!armErase) { setArmErase(true); setTimeout(() => setArmErase(false), 4000); return; }
              try { localStorage.setItem("omh-v2-before-import", localStorage.getItem(STORE_KEY) ?? ""); } catch { /* ignore */ }
              replace(emptyBook(), "Book erased");
              setArmErase(false);
            }}><Trash2 size={15} />{armErase ? "Tap again" : "Erase"}</button>
          </div>
        </div>
      </section>

      <p className="foot-note">Our Money Hub · Created by Arnold Rurangwa / Arnova Group</p>
    </div>
  );
}
