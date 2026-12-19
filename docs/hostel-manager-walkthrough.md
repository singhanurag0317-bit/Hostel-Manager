# Hostel Manager: a 60-second walkthrough

This is an **illustrated walkthrough**, not a screenshot or a public login. The example uses fictional data. The [hosted app](https://hostel-manager-chi.vercel.app/) is invite-only.

![Three steps: assign a bed, report a problem, and confirm resolution](hostel-manager-walkthrough.svg)

| Time | What the workflow shows | What the implementation does |
| --- | --- | --- |
| 0–15 sec | An administrator assigns Alice a bed in room R-10. | The server checks the administrator role. The database prevents assigning the same bed twice. |
| 15–35 sec | Alice signs in separately, sees R-10 under her assignment, and reports a broken desk light. | The app reads the assignment from the shared database. Alice can submit a complaint and see her own records. |
| 35–55 sec | The administrator replies and marks the complaint resolved. Alice sees the updated status when she signs in again. | The response and status persist across sessions. Other students cannot see Alice's complaint. |

**What to look at in the code:** the [hosted application](../PROJECT/hosted-release/application.mjs) implements role and ownership checks; the [schema](../PROJECT/hosted-release/schema.mjs) protects bed assignments; and the [synthetic-data integration test](../PROJECT/hosted-release/application.test.mjs) covers assignment, conflict rejection, resolution, persistence, and record isolation.

To try it without hosted access, use the [isolated local sandbox](../PROJECT/persistent-preview/README.md). It does not use the production database. Hostel Manager records rent status but does not process payments.
