# Security

Our Money Hub is a static site with sample data only.

- No accounts, passwords or sessions, and no server or database behind the site.
- The site never sends a token. GitHub data comes from the public, unauthenticated API and covers public repositories only.
- Untrusted text from GitHub is escaped before it is shown, and only http(s) links are rendered.
- The Render config sends a strict Content-Security-Policy, `X-Frame-Options: DENY`, `nosniff`, a referrer policy and a permissions policy.
- `npm run build` refuses to publish if the output contains anything that looks like a secret or a database connection string.
- Database backups and exports (`*.sql`, `*.dump`, `backups/`, `exports/`) are git-ignored.

To report a problem, contact Arnold Rurangwa / Arnova Group privately rather than opening a public issue.
