# Security

Our Money Hub is a static site. People's money data never leaves their device.

- No accounts, passwords or sessions, and no server or database behind the site.
- Data is stored in the browser's localStorage. Backups are files the user downloads and keeps.
- The only network requests are the app's own files and two public, keyless exchange-rate APIs.
- The Render config sends a strict Content-Security-Policy, `X-Frame-Options: DENY`, `nosniff`, a referrer policy and a permissions policy.
- `npm run build` refuses to publish if the output contains anything that looks like a secret or a database connection string.
- Database backups and exports (`*.sql`, `*.dump`, `backups/`, `exports/`) are git-ignored.

To report a problem, contact Arnold Rurangwa / Arnova Group privately rather than opening a public issue.
