# Our Money Hub

A simple money dashboard: income, expenses, savings, profit and loss, budgets, subscriptions and future projects, shown in PLN, RWF, USD, EUR or GBP with live exchange rates. It also has a live board of Arnold Rurangwa's public GitHub projects.

Created by Arnold Rurangwa / Arnova Group.

**Every amount in this app is sample data.** There are no accounts, no sign-in and no server database. Anything you change is saved in your own browser only.

## How it works

- Plain HTML, CSS and JavaScript modules in `site/`. No framework and no dependencies.
- Exchange rates come from [open.er-api.com](https://www.exchangerate-api.com) (it includes RWF), then [Frankfurter](https://frankfurter.dev) (ECB). They are cached in the browser for 6 hours, and `site/data/fx.json` is the offline fallback.
- GitHub projects come from the public, unauthenticated GitHub API (`/users/Arnold-RG/repos` and each public repo's commits, open issues and pull requests, and latest Actions run). Results are cached in the browser. When GitHub's hourly limit is reached the page says so and shows `site/data/projects.json`, a saved copy refreshed by a scheduled workflow.

## Run it locally

```bash
npm run serve      # http://localhost:4321
npm test
npm run build      # writes dist/ and checks it for secrets
```

## Deploy

`render.yaml` describes one Render Static Site: build command `npm run build`, publish directory `dist`. It needs no environment variables.
