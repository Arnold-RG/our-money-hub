import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import {
  House, ShoppingCart, Bus, Wifi, Repeat, Cpu, HeartHandshake, Utensils, HeartPulse, ShoppingBag, GraduationCap, Zap, User,
  Circle, Briefcase, Laptop, Gift, RotateCcw, PiggyBank, ShieldCheck, Landmark, TrendingUp, Target, X, ChevronLeft, ChevronRight,
  CircleAlert, TriangleAlert, CircleCheck, Info, type LucideIcon,
} from "lucide-react";
import { categoryColor } from "../lib/categories";
import { fmt, fmtBare } from "../lib/money";
import { monthLabel, addMonths } from "../lib/dates";
import type { Currency } from "../lib/types";
import type { Level } from "../lib/insights";

const ICONS: Record<string, LucideIcon> = {
  Rent: House, Housing: House, Groceries: ShoppingCart, Transport: Bus, "Phone & internet": Wifi, Subscriptions: Repeat,
  "Cloud & AI tools": Cpu, "Family support": HeartHandshake, "Eating out": Utensils, Health: HeartPulse, Shopping: ShoppingBag,
  Education: GraduationCap, Utilities: Zap, Personal: User, Salary: Briefcase, Freelance: Laptop, Bonus: Gift, Refund: RotateCcw,
  "Other income": TrendingUp, Savings: PiggyBank, "Emergency fund": ShieldCheck, "IKE retirement": Landmark, Investments: TrendingUp,
  "Project fund": Target,
};

export function CatIcon({ category, size = 40 }: { category: string; size?: number }) {
  const I = ICONS[category] ?? Circle;
  const color = categoryColor(category);
  return (
    <span className="cat-ico" style={{ color, width: size, height: size }} aria-hidden="true">
      <I size={Math.round(size * 0.45)} strokeWidth={2.1} />
    </span>
  );
}

export function LevelIcon({ level, size = 17 }: { level: Level; size?: number }) {
  const I = level === "alert" ? CircleAlert : level === "warn" ? TriangleAlert : level === "good" ? CircleCheck : Info;
  return <I size={size} aria-hidden="true" />;
}
export const LEVEL_LABEL: Record<Level, string> = { alert: "Alert", warn: "Heads-up", info: "Note", good: "Good" };

/** Tweens a number when it changes. Respects reduced motion. */
export function useTween(value: number, ms = 700): number {
  const [v, setV] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !Number.isFinite(value)) {
      setV(value);
      from.current = value;
      return;
    }
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / ms);
      const e = 1 - Math.pow(1 - k, 3);
      setV(a + (value - a) * e);
      if (k < 1) raf = requestAnimationFrame(step);
      else from.current = value;
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      from.current = value;
    };
  }, [value, ms]);
  return v;
}

export function Money({ value, cur, sign, smart = true, className = "", animate = false, bare = false }: { value: number; cur: Currency; sign?: boolean; smart?: boolean; className?: string; animate?: boolean; bare?: boolean }) {
  const t = useTween(value);
  const shown = animate ? Math.round(t * 100) / 100 : value;
  const whole = animate ? Math.abs(value - Math.round(value)) < 0.005 : smart;
  return <span className={`num ${className}`}>{bare ? fmtBare(shown, cur, { smart: whole }) : fmt(shown, cur, { smart: whole, sign })}</span>;
}

export function Progress({ ratio, level = "good", label }: { ratio: number; level?: Level; label: string }) {
  const w = Math.max(0, Math.min(1, ratio)) * 100;
  const cls = level === "alert" ? "over" : level === "warn" ? "warn" : "";
  return (
    <div className={`progress ${cls}`} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ratio * 100)}>
      <span style={{ width: `${w}%` }} />
    </div>
  );
}

export function Empty({ icon, title, body, action }: { icon: ReactNode; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <div className="ico">{icon}</div>
      <h3>{title}</h3>
      {body && <p>{body}</p>}
      {action}
    </div>
  );
}

export function MonthSwitch({ month, setMonth, max }: { month: string; setMonth: (m: string) => void; max?: string }) {
  return (
    <div className="month-switch" role="group" aria-label="Month">
      <button type="button" onClick={() => setMonth(addMonths(month, -1))} aria-label="Previous month"><ChevronLeft size={17} /></button>
      <span aria-live="polite">{monthLabel(month, "short")}</span>
      <button type="button" onClick={() => setMonth(addMonths(month, 1))} aria-label="Next month" disabled={!!max && month >= max}><ChevronRight size={17} /></button>
    </div>
  );
}

export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string; className?: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" className={o.className} aria-pressed={value === o.value} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <span className="switch">
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-label={label} />
      <span />
    </span>
  );
}

/** Bottom sheet on phones, centred dialog on larger screens. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const [closing, setClosing] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(null);
  const close = () => {
    if (closing) return;
    setClosing(true);
    setTimeout(onClose, 200);
  };
  useEffect(() => {
    opener.current = document.activeElement;
    const el = ref.current;
    const first = el?.querySelector<HTMLElement>("[data-autofocus]") ?? el?.querySelector<HTMLElement>("input, select, textarea, button");
    setTimeout(() => first?.focus({ preventScroll: true }), 60);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "Tab" && el) {
        const f = [...el.querySelectorAll<HTMLElement>("a, button, input, select, textarea, [tabindex]:not([tabindex='-1'])")].filter((x) => !x.hasAttribute("disabled"));
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      (opener.current as HTMLElement | null)?.focus?.({ preventScroll: true });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <>
      <div className={`scrim${closing ? " closing" : ""}`} onClick={close} />
      <div ref={ref} className={`sheet${closing ? " closing" : ""}`} role="dialog" aria-modal="true" aria-labelledby="sheet-title">
        <div className="grab" />
        <div className="sheet-head">
          <h2 id="sheet-title">{title}</h2>
          <button type="button" className="icon-btn ghost" onClick={close} aria-label="Close"><X size={20} /></button>
        </div>
        <SheetCloseContext.Provider value={close}>{children}</SheetCloseContext.Provider>
      </div>
    </>
  );
}

const SheetCloseContext = createContext<() => void>(() => {});
export const useSheetClose = () => useContext(SheetCloseContext);
