# Our Money Hub

A private money planner: income, spending, savings, budgets, subscriptions and goals, with a budget advisor, spending alerts and live exchange rates for PLN, RWF, USD, EUR and GBP.

Created by Arnold Rurangwa / Arnova Group.

**Your data stays private on this device.** There is no account, no sign-in, no server database and no tracking. Everything is saved in your own browser (localStorage). Use **Settings → Backup** to export a JSON file and import it on another device.

## What it does

- **Overview**: left to spend, income, spent, saved, savings rate, days to payday, a spending meter (share of spendable money used against share of the pay cycle gone), cash flow for six months, spending as a share of income, budgets, what's coming up and plain-words insights.
- **Money**: every entry, grouped by day, with search and filters for month, type and category. Tap any entry to edit or delete it (with undo).
- **Repeating entries**: the salary and any monthly bill are added automatically on their day.
- **Budgets**: monthly limits per category with a heads-up at 75% and an alert at 90% (both editable).
- **Budget Advisor**: a money health score with reasons, your needs/wants/savings split against 50/30/20 or your own plan, ranked recommendations with the yearly effect, the ideal split of a payday, a savings outlook for 6/12/24 months and a what-if planner that can turn its result into budgets. All rule-based and worked out in the browser.
- **Subscriptions**: monthly and yearly cost, share of income, next charge, and gentle hints when a subscription looks double-counted or missing from the ledger. Hints never change anything by themselves.
- **Goals**: savings targets with progress and the monthly amount needed.
- **Settings**: display currency and rates, payday and repeating entries, alert thresholds, optional browser notifications, export/import, and a restore from the previous version's data.

## Moving from the previous version

On first load the app reads the previous version's data (`omh-demo-data-v1`), saves an untouched copy under `omh-legacy-backup-v1`, and converts it. The old key is never deleted. The latest salary entry becomes a monthly repeating entry.

## How it works

- React + TypeScript, bundled by Vite into a static site. No backend.
- Exchange rates come from [open.er-api.com](https://www.exchangerate-api.com) (it includes RWF), then [Frankfurter](https://frankfurter.dev) (ECB). They are cached for 6 hours, and `public/data/fx.json` is the offline fallback, refreshed by a scheduled workflow.
- Fonts (Inter, Space Grotesk) are bundled, so the site loads nothing from third parties except the two rate APIs.

## Run it locally

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests (migration, maths, insights, advisor, rates)
npm run build      # type-check, build dist/ and check it for secrets
npm run preview    # serve dist/ on http://localhost:4321
```

## Deploy

`render.yaml` describes one Render Static Site: build command `npm run build`, publish directory `dist`. It needs no environment variables.
