// Demo data lives in this browser only (localStorage). No server, no database.
import { buildDemo, DEMO_VERSION } from "./demo-data.js";

export const STORE_KEY = "omh-demo-data-v1";

export function load(storage = globalThis.localStorage, today = new Date()) {
  try {
    const raw = storage?.getItem(STORE_KEY);
    if (raw) {
      const d = JSON.parse(raw);
      if (d && d.version === DEMO_VERSION && Array.isArray(d.transactions)) return d;
    }
  } catch {
    /* fall back to fresh demo data */
  }
  return buildDemo(today);
}

export function save(data, storage = globalThis.localStorage) {
  try {
    storage?.setItem(STORE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function reset(storage = globalThis.localStorage, today = new Date()) {
  try {
    storage?.removeItem(STORE_KEY);
  } catch {
    /* ignore */
  }
  return buildDemo(today);
}

export function nextId(prefix) {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}
