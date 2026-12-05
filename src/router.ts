import { useEffect, useState } from "react";

export type Route = "overview" | "transactions" | "budgets" | "advisor" | "subscriptions" | "goals" | "settings";
export const ROUTES: Route[] = ["overview", "transactions", "budgets", "advisor", "subscriptions", "goals", "settings"];

function parse(): Route {
  const h = window.location.hash.replace(/^#\/?/, "").split(/[?/]/)[0];
  if (h === "" || h === "dashboard") return "overview";
  if (h === "money") return "transactions";
  if (h === "more") return "settings";
  return (ROUTES as string[]).includes(h) ? (h as Route) : "overview";
}

export function href(r: Route): string {
  return r === "overview" ? "#/" : `#/${r}`;
}

export function useRoute(): Route {
  const [r, setR] = useState<Route>(parse);
  useEffect(() => {
    const on = () => {
      setR(parse());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return r;
}

export function go(r: Route) {
  window.location.hash = href(r);
}
