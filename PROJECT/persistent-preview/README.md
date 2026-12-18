# Persistent Hostel Manager sandbox

This separate Node.js service is a synthetic-data local preview, not the public Vercel demo. The existing Next.js site, build configuration, permissions, and Vercel setup are unchanged. This service does not read the browser demo's records or any production database.

## Run locally

Use Node.js 24 or later, with no dependency installation. From this directory:

```sh
mkdir -p "$HOME/.hostel-sandbox"
chmod 700 "$HOME/.hostel-sandbox"
export HOSTEL_DB="$HOME/.hostel-sandbox/synthetic.sqlite"
node start.mjs
```

Open the printed loopback URL. Register a student from the page. Use the same path in a second terminal to provision a synthetic administrator via stdin (no signup route can select administrator). Put JSON containing name, email and password in a private file **outside the checkout**, then run `node start.mjs provision-admin < /path/to/private-synthetic-input.json`. Do not commit accounts or the database. Never enter real personal or payment data in this preview.

The second terminal and different browsers can access the same local DB through the process. Stop/start the process with the same DB path to verify persistence. The login page can be used at 127.0.0.1 only; this is intentionally not an internet deployment. Verify with `node --test app.test.mjs`.

## Why this architecture

The current demo is exported as static files to Vercel and uses browser-local storage. The repository's earlier Spring service is separate and the frontend's old Axios adapter was not wired to authenticated API requests. The earlier Supabase draft is disconnected and is not a safe ready-made migration. Supabase with corrected row-level access policies and its hosted auth would be a good longer-term option; this isolated proof needs neither provider credentials nor Docker. The isolated Node server owns all authorization and SQLite accesses and runs as one process on loopback.

## Explain it in an interview

- **Schema:** Users anchor student profiles and sessions. Rooms contain beds; each student can reference one bed, and the unique bed constraint prevents double assignment. Complaints and rent belong to students. Rent records are unique per student and month. Notices are shared across authenticated users. Amounts here are whole rupees and no payments are processed.
- **Authentication:** Password verification uses a unique salt and scrypt. The server gives the browser a random session cookie; only its digest is stored in the database. Logout invalidates the server session. A request's identity comes from that session, not a role chosen in the UI.
- **Authorization:** Student views are scoped to the signed-in student; admin routes check the server's role before writing. Origin checks protect JSON POSTs in addition to the same-site cookie. Device-local storage is not the source of truth.
- **API and UI:** Sign-in and student registration are separate requests from `GET /dashboard`; the page calls JSON endpoints for rooms, assignments, student status, complaint submission/reply, notices and rent. It displays narrow validation failures and generic internal errors.
- **What prevents conflicting allocation?** The operation checks availability and writes inside an immediate transaction, and the database uniqueness constraint is a separate guarantee. Deactivating a student releases their bed.
- **What is not production-ready?** No published HTTPS deployment, backup/restore process, email verification/recovery, shared rate limiter, session management UI, or migrations beyond the initial schema. The server startup CLI is loopback-only; do not advertise the feature as production deployed. For a supervised single-node pilot, use a dedicated HTTPS reverse proxy, explicit trusted origin and Secure cookies, a protected persistent volume, backups, and separate test/production secrets. For serverless or multiple nodes, move to centrally managed Postgres with reviewed migrations and a shared auth solution rather than writing SQLite to ephemeral instance disks.
