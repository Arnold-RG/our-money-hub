// Date helpers that work on plain YYYY-MM-DD strings in the device's local time.
export function pad(n: number): string {
  return String(n).padStart(2, "0");
}

export function isoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function monthKey(d: Date | string): string {
  if (typeof d === "string") return d.slice(0, 7);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export function parseMonth(key: string): { y: number; m: number } {
  const [y, m] = key.split("-").map(Number);
  return { y, m: m - 1 };
}

export function addMonths(key: string, n: number): string {
  const { y, m } = parseMonth(key);
  const d = new Date(y, m + n, 1);
  return monthKey(d);
}

export function daysInMonth(y: number, m: number): number {
  return new Date(y, m + 1, 0).getDate();
}

export function dateInMonth(key: string, day: number): string {
  const { y, m } = parseMonth(key);
  const d = Math.min(Math.max(1, day), daysInMonth(y, m));
  return `${key}-${pad(d)}`;
}

export function monthLabel(key: string, style: "long" | "short" = "long"): string {
  const { y, m } = parseMonth(key);
  return new Date(y, m, 1).toLocaleDateString("en-GB", { month: style, year: "numeric" });
}

export function monthShort(key: string): string {
  const { y, m } = parseMonth(key);
  return new Date(y, m, 1).toLocaleDateString("en-GB", { month: "short" });
}

export function dayLabel(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

export function shortDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function daysBetween(fromIso: string, toIso: string): number {
  const [a, b, c] = fromIso.split("-").map(Number);
  const [x, y, z] = toIso.split("-").map(Number);
  return Math.round((Date.UTC(x, y - 1, z) - Date.UTC(a, b - 1, c)) / 86400000);
}

/** Next date (today or later) that falls on `day` of a month. */
export function nextOnDay(todayIso: string, day: number): string {
  const key = monthKey(todayIso);
  const thisMonth = dateInMonth(key, day);
  if (thisMonth >= todayIso) return thisMonth;
  return dateInMonth(addMonths(key, 1), day);
}

export function today(): string {
  return isoDate(new Date());
}
