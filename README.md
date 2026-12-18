# Hostel Manager

Hostel Manager is an interactive hostel-management **demo**. Administrators can track rooms, beds, complaints, notices, and rent status. Students can view their room assignment, file complaints, and read notices.

**Deployment:** [Hostel Manager on Vercel](https://hostel-manager-chi.vercel.app/)

## How the demo works

The deployed app is a static Next.js App Router export using React, TypeScript, and Tailwind CSS. It saves demo accounts and records in the current browser's local storage. Data is not shared between browsers, browser profiles, or devices. Student and admin screens are UI demonstrations, not server-enforced access control. The repository still contains earlier Supabase and Spring backend code, but the current frontend does not connect to either. It does not process payments.

**Use synthetic data only.** Do not enter real names, student records, emails, or passwords. Demo passwords are not protected by server authentication. To remove your demo data, clear the browser's site data for the local or deployed demo URL.

## Run locally

From a checkout, use Node.js 20.9+ and npm. No Supabase project, API key, or database is needed.

```bash
cd PROJECT/frontend
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). For production-style output, run `npm run build` in that same directory; Next.js exports static files to `out/`.

## Try the room assignment workflow

1. Create a made-up student account, then sign out.
2. In the **same browser profile**, create a separate made-up admin account.
3. Add a room on **Rooms**. Open **Students** and assign an available bed to the student.
4. Sign out and sign back into the student demo account. The dashboard shows the assigned room and bed.

This workflow joins local demo accounts, students, rooms, and beds by ID. A stock room has beds whose availability is managed by admin UI. For a real deployment, the next step would be to connect the app to authenticated backend storage, enforce roles and ownership on the server, and make assignment updates transactional.

## Checks

From `PROJECT/frontend`, run `npm test` with Node.js 22.13+ for local data regressions (synthetic browser storage). The browser workflow above is the manual smoke test.

## Project author

Built by [Anurag Singh](https://github.com/singhanurag0317-bit).

## Separate persistent sandbox

A [local server preview](PROJECT/persistent-preview/) demonstrates shared records and server-side sessions with synthetic data. It does not replace the public static demo.
