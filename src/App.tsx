import { useEffect, useMemo, useState, type ReactNode } from "react";
import { LayoutDashboard, ArrowLeftRight, Wallet, Sparkles, Repeat, Target, Settings as Cog, Plus, Lock, Upload, FlaskConical, PieChart } from "lucide-react";
import { AppProvider, useApp } from "./state";
import { href, useRoute, type Route } from "./router";
import { SheetHost } from "./components/forms";
import { MonthSwitch } from "./components/ui";
import { Overview } from "./pages/Overview";
import { Transactions } from "./pages/Transactions";
import { Budgets } from "./pages/Budgets";
import { Advisor } from "./pages/Advisor";
import { Subscriptions } from "./pages/Subscriptions";
import { Goals } from "./pages/Goals";
import { Settings } from "./pages/Settings";
import { emptyBook, importJson } from "./lib/store";
import { sampleBook } from "./lib/sample";
import { insights } from "./lib/insights";
import { monthKey, today as todayIso } from "./lib/dates";

const NAV: { id: Route; label: string; icon: ReactNode }[] = [
  { id: "overview", label: "Overview", icon: <LayoutDashboard size={20} /> },
  { id: "transactions", label: "Money", icon: <ArrowLeftRight size={20} /> },
  { id: "budgets", label: "Budgets", icon: <Wallet size={20} /> },
  { id: "advisor", label: "Advisor", icon: <Sparkles size={20} /> },
  { id: "subscriptions", label: "Subscriptions", icon: <Repeat size={20} /> },
  { id: "goals", label: "Goals", icon: <Target size={20} /> },
  { id: "settings", label: "Settings", icon: <Cog size={20} /> },
];
const PLAN: Route[] = ["budgets", "advisor", "subscriptions", "goals"];
const TITLES: Record<Route, string> = { overview: "Overview", transactions: "Money", budgets: "Budgets", advisor: "Budget Advisor", subscriptions: "Subscriptions", goals: "Goals", settings: "Settings" };

function Shell() {
  const { book, month, setMonth, today, openSheet, toasts, dismissToast, update, cur, rates, saveError } = useApp();
  const route = useRoute();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 4);
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  useEffect(() => {
    document.title = `${TITLES[route]} · Our Money Hub`;
  }, [route]);
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key.toLowerCase() === "n" && !e.metaKey && !e.ctrlKey && !e.altKey && !/input|textarea|select/i.test(t.tagName) && !document.querySelector(".sheet")) {
        e.preventDefault();
        openSheet({ kind: "entry" });
      }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [openSheet]);

  // Optional notifications for new alerts (only if turned on in Settings and allowed by the browser).
  const alerts = useMemo(() => (book ? insights(book, monthKey(today), today, cur, rates).filter((i) => i.level === "alert" || i.level === "warn") : []), [book, today, cur, rates]);
  useEffect(() => {
    if (!book?.settings.notify || !("Notification" in window) || Notification.permission !== "granted") return;
    let seen: Record<string, string> = {};
    try { seen = JSON.parse(localStorage.getItem("omh-notified-v1") || "{}"); } catch { seen = {}; }
    for (const a of alerts) {
      if (seen[a.id] === today) continue;
      try { new Notification(a.title, { body: a.body, icon: "/apple-touch-icon.png", tag: a.id }); } catch { /* iOS outside Home Screen */ }
      seen[a.id] = today;
    }
    try { localStorage.setItem("omh-notified-v1", JSON.stringify(seen)); } catch { /* ignore */ }
  }, [alerts, book?.settings.notify, today]);

  if (!book) return <Welcome />;

  const monthPages: Route[] = ["overview", "budgets", "advisor", "subscriptions"];
  const page = { overview: <Overview />, transactions: <Transactions />, budgets: <Budgets />, advisor: <Advisor />, subscriptions: <Subscriptions />, goals: <Goals />, settings: <Settings /> }[route];
  const isPlan = PLAN.includes(route);
  const mobileNav: { id: Route | "add"; label: string; icon: ReactNode }[] = [
    { id: "overview", label: "Overview", icon: <LayoutDashboard size={21} /> },
    { id: "transactions", label: "Money", icon: <ArrowLeftRight size={21} /> },
    { id: "add", label: "Add", icon: <Plus size={26} strokeWidth={2.4} /> },
    { id: "budgets", label: "Plan", icon: <PieChart size={21} /> },
    { id: "settings", label: "Settings", icon: <Cog size={21} /> },
  ];

  return (
    <div className="app">
      <a href="#main" className="skip" onClick={(e) => { e.preventDefault(); document.getElementById("main")?.focus(); }}>Skip to content</a>
      <aside className="sidebar" aria-label="Sidebar">
        <a className="brand" href="#/"><span className="brand-logo">M</span><span><b>Our Money Hub</b><small>Private · on this device</small></span></a>
        <nav aria-label="Main"><ul>{NAV.map((n) => <li key={n.id}><a href={href(n.id)} aria-current={route === n.id ? "page" : undefined}>{n.icon}{n.label}</a></li>)}</ul></nav>
        <button className="btn primary add-btn" onClick={() => openSheet({ kind: "entry" })}><Plus size={18} />Add entry <kbd className="dim" style={{ fontSize: 11, marginLeft: 4, opacity: 0.7 }}>N</kbd></button>
        <div className="sidebar-foot"><span><Lock size={12} style={{ display: "inline", verticalAlign: -1 }} /> Your data stays private on this device.</span><span>Created by Arnold Rurangwa / Arnova Group</span></div>
      </aside>
      <main className="main" id="main" tabIndex={-1}>
        <header className={`topbar${scrolled ? " scrolled" : ""}`}>
          <h1 className="page-title">{route === "advisor" ? <><span className="t-long">Budget </span>Advisor</> : route === "subscriptions" ? <><span className="t-long">Subscriptions</span><span className="t-short">Recurring</span></> : TITLES[route]}</h1>
          <div className="topbar-actions">
            {monthPages.includes(route) && <MonthSwitch month={month} setMonth={setMonth} />}
            <button type="button" className="chip-btn" onClick={() => openSheet({ kind: "currency" })} aria-label={`Show totals in ${cur}. Change currency`}>{cur}</button>
          </div>
        </header>
        {isPlan && (
          <nav className="sub-tabs" aria-label="Plan">
            {PLAN.map((p) => <a key={p} href={href(p)} aria-current={route === p ? "page" : undefined}>{TITLES[p] === "Budget Advisor" ? "Advisor" : TITLES[p]}</a>)}
          </nav>
        )}
        {book.meta.sample && (
          <div className="banner"><FlaskConical size={18} /><div>You're looking at <b>sample data</b>. Clear it in Settings when you're ready to start your own.</div></div>
        )}
        {saveError && <div className="alert-banner alert" role="alert"><div><b>Couldn't save on this device.</b><small> Your browser may be in private mode or full. Export a backup in Settings.</small></div></div>}
        <div className="page" key={route}>{page}</div>
        <p className="foot-note">Your data stays private on this device · Our Money Hub by Arnold Rurangwa / Arnova Group</p>
      </main>
      <nav className="bottom-nav" aria-label="Main">
        <ul>
          {mobileNav.map((n) => (
            <li key={n.id} style={{ display: "grid" }}>
              {n.id === "add" ? (
                <button type="button" className="fab" onClick={() => openSheet({ kind: "entry" })} aria-label="Add entry">{n.icon}</button>
              ) : (
                <a href={href(n.id as Route)} aria-current={(n.id === "budgets" ? isPlan : route === n.id) ? "page" : undefined}>{n.icon}<span>{n.label}</span></a>
              )}
            </li>
          ))}
        </ul>
      </nav>
      <SheetHost />
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div className="toast" key={t.id} role="status">
            <span>{t.text}</span>
            {t.undo && <button type="button" onClick={() => { const u = t.undo!; update(() => u, "Undone"); dismissToast(t.id); }}>Undo</button>}
          </div>
        ))}
      </div>
    </div>
  );
}

function Welcome() {
  const { replace, toast } = useApp();
  const pick = async (f: File) => {
    try {
      replace(importJson(await f.text(), todayIso()), "Backup restored");
    } catch (e) {
      toast(e instanceof Error ? e.message : "That file could not be read.");
    }
  };
  return (
    <main className="welcome">
      <div className="welcome-card page">
        <span className="brand-logo" style={{ width: 52, height: 52, fontSize: 22, borderRadius: 16 }}>M</span>
        <h1>Your money,<br /><em>clear at a glance.</em></h1>
        <p>Track income, spending and savings, see where every złoty goes, and get a plan that fits your payday.</p>
        <ul>
          <li><Lock size={18} />Your data stays private on this device. No account needed.</li>
          <li><Sparkles size={18} />Budget advisor, spending alerts and insights.</li>
          <li><Repeat size={18} />Salary and bills added automatically each month.</li>
        </ul>
        <div style={{ display: "grid", gap: 10 }}>
          <button className="btn primary" onClick={() => replace(emptyBook(), "Your book is ready")}>Start my book</button>
          <button className="btn secondary" onClick={() => replace(sampleBook(todayIso()), "Sample data loaded")}><FlaskConical size={17} />Explore with sample data</button>
          <label className="btn ghost" style={{ cursor: "pointer" }}><Upload size={17} />Restore a backup<input type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) pick(f); }} /></label>
        </div>
        <p className="foot-note">Created by Arnold Rurangwa / Arnova Group</p>
      </div>
    </main>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  );
}
