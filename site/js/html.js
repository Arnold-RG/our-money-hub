// Tiny safe HTML templating: every interpolated value is escaped unless wrapped in raw().
const RAW = Symbol("raw");
export function raw(s) {
  return { [RAW]: true, s: String(s) };
}
export function esc(v) {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
function part(v) {
  if (v == null || v === false) return "";
  if (Array.isArray(v)) return v.map(part).join("");
  if (typeof v === "object" && v[RAW]) return v.s;
  return esc(v);
}
export function h(strings, ...vals) {
  let out = strings[0];
  for (let i = 0; i < vals.length; i += 1) out += part(vals[i]) + strings[i + 1];
  return raw(out);
}
export function safeUrl(u) {
  try {
    const url = new URL(u);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}
