# Hostel Manager

[Open Hostel Manager](https://hostel-manager-chi.vercel.app/) on its public Vercel address. The hosted app uses a Vercel Function and an independent Turso/libSQL database. Administrators manage rooms and beds, respond to complaints, post notices, and record rent status. Students can see their own assignment and rent, read notices, and file complaints. This app does not collect payments.

Access is by invitation. Use only fictional student data unless the operator explicitly approves real use. Existing browser-local records were not imported.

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
