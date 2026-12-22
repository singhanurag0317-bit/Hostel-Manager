# Hostel Manager

Assign beds, manage complaints and track rent status in a shared hostel database. Administrators manage rooms and publish notices. Students can view their own assignment and rent status, read notices and file complaints. The app does not collect payments.

**[View the walkthrough](https://portfolio-i5bp.vercel.app/work/hostel-manager#walkthrough)** · [Sign in by invitation](https://hostel-manager-chi.vercel.app/) · [Role and assignment tests](PROJECT/hosted-release/application.test.mjs)

**Stack** · Node.js, Vercel Functions and Turso/libSQL. The hosted database is independent of earlier browser-local records, which were not imported.

Use only fictional student data unless the operator explicitly approves real use.

## 60-second walkthrough

[See the room assignment and complaint workflow](docs/hostel-manager-walkthrough.md). No account is needed to view the walkthrough.

![Illustrated admin and student workflow using fictional data](docs/hostel-manager-walkthrough.svg)

## Architecture and setup

- The hosted interface is served at `/managed/`. It calls a same-origin JSON API at `/api/hostel`.
- The server checks session, role and student ownership. The database enforces one student per bed. Shared records persist across sessions and deployments.
- Preview and Production have separate databases. See the [deployment runbook and API reference](PROJECT/hosted-release/README.md) for setup, secrets, schema and verification.
- The old static React/Next.js frontend remains in `PROJECT/frontend` for source reference. Its browser-local data was separate. Earlier Spring and Supabase code is not used by the hosted app.
- The [local Node.js and SQLite sandbox](PROJECT/persistent-preview/) runs independently on synthetic data.

## Checks

From the root use Node.js 24 and run:

```sh
npm ci
node --test PROJECT/persistent-preview/app.test.mjs PROJECT/hosted-release/application.test.mjs
npm --prefix PROJECT/frontend ci
npm run build
```

## Author

Built by [Anurag Singh](https://github.com/singhanurag0317-bit).
