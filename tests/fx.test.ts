import { describe, expect, it } from "vitest";
import { MemStorage } from "./fixtures";
import { loadRates } from "../src/lib/fx";
import { convert, fmt, parseAmount } from "../src/lib/money";

const ok = (body: unknown) => Promise.resolve({ ok: true, json: () => Promise.resolve(body) } as Response);
const fail = () => Promise.reject(new Error("offline"));

describe("fx", () => {
  it("uses open.er-api first", async () => {
    const f = (() => ok({ result: "success", time_last_update_unix: 1764892800, rates: { RWF: 360, USD: 0.25, EUR: 0.23, GBP: 0.19 } })) as unknown as typeof fetch;
    const r = await loadRates({ fetchImpl: f, storage: new MemStorage() });
    expect(r!.status).toBe("live");
    expect(r!.rates.RWF).toBe(360);
  });
  it("falls back to the snapshot when offline", async () => {
    const snap = { rates: { RWF: 362, USD: 0.24, EUR: 0.22, GBP: 0.18 }, source: "snap", asOf: "2026-12-05T00:00:00Z", fetchedAt: "2026-12-05T00:00:00Z", status: "snapshot" as const };
    const r = await loadRates({ fetchImpl: fail as unknown as typeof fetch, storage: new MemStorage(), snapshot: snap });
    expect(r!.status).toBe("snapshot");
  });
  it("converts and formats", () => {
    expect(convert(100, "PLN", "USD", { USD: 0.25 })).toBe(25);
    expect(convert(25, "USD", "PLN", { USD: 0.25 })).toBe(100);
    expect(fmt(4321, "PLN").replace(/\u00a0/g, " ")).toBe("PLN 4,321.00");
    expect(fmt(-30, "PLN", { smart: true }).replace(/\u00a0/g, " ")).toBe("−PLN 30");
    expect(parseAmount("4 321,50")).toBe(4321.5);
    expect(parseAmount("4,321.50")).toBe(4321.5);
    expect(parseAmount("abc")).toBeNull();
    expect(parseAmount("0")).toBeNull();
  });
});
