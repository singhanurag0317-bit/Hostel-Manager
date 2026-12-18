# Hostel Manager

Hostel Manager is a full-stack web app for hostel administrators and students. It brings room and bed assignments, complaints, notices, and rent tracking into one place.

**Deployment:** [Hostel Manager on Vercel](https://hostel-manager-chi.vercel.app/)

## What it does

| Administrators | Students |
| --- | --- |
| Track occupancy, room and bed assignments, and rent status. | View their assigned room and bed. |
| Respond to complaints and publish notices. | File complaints, check their status, and read notices. |

Rent tracking records payment status; it is not a payment checkout.

## Tech stack

- **Web app:** Next.js 16 (App Router), React, TypeScript, and Tailwind CSS.
- **Data and authentication:** Supabase (PostgreSQL and email/password authentication).
- **Realtime:** Supabase subscriptions update views when rooms, complaints, or notices change.

## Run locally

You need Node.js 20.9 or newer, npm, and a Supabase project configured with the application schema and test accounts.

```bash
git clone https://github.com/singhanurag0317-bit/Hostel-Manager.git
cd Hostel-Manager/PROJECT/frontend
npm install
```

Create `PROJECT/frontend/.env.local` with your Supabase project URL and client-side anon key:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

Do not put a Supabase service-role key in a `NEXT_PUBLIC_` variable or commit your local environment file.

From `PROJECT/frontend`, start the app:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). To exercise the full workflows against a new Supabase project, set up the app’s tables, permissions, and test accounts first.

## Data model

- `profiles`: user profiles and roles.
- `rooms` and `beds`: room layout and occupancy.
- `students`: student records and bed assignments.
- `complaints` and `notices`: issue tracking and announcements.
- `rent`: payment records and status.

## Project author

Built by [Anurag Singh](https://github.com/singhanurag0317-bit).
