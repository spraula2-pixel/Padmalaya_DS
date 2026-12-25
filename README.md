# Padmalaya Driving Training School

React, Vite, Tailwind and Lucide provide a single student and staff website. Express and Prisma share a PostgreSQL database. Use Node.js 22.12+ or 24 LTS with npm. The local test machine used Node 20.14, below Helmet 9's declared minimum. Use a supported version for deployment.

## Start locally

Run these commands from the project root. For a new checkout, install dependencies once.

```powershell
npm ci
npm run local
```

Leave that terminal open. This starts the optional development PostgreSQL server on loopback port 55433, persists its cluster in .local/pg and creates .env if missing. To use an existing PostgreSQL instance instead, copy .env.example to .env and set DATABASE_URL. Use an empty UTF-8 database with schema creation privileges. Keep both .env and .local private. Avoid cloud syncing or sharing live database files. Use synthetic records locally.

In a second terminal, run the following.

```powershell
npm run setup
npm run admin
npm run dev
```

Setup generates Prisma Client, applies the committed SQL migrations and seeds 12 morning and 8 evening slots idempotently. The admin command prompts twice without echoing the password. Use 14 or more characters and at most 72 UTF-8 bytes. Repeating the command rotates the bcrypt hash and revokes admin sessions. An ephemeral ADMIN_PASSWORD environment variable is supported for non-interactive initialization. Remove it immediately afterwards.

Open [the student portal](http://localhost:5173). The Vite proxy sends /api to port 3000. On subsequent starts run local and dev in separate terminals. Use Ctrl+C for graceful shutdown. Stop the app before regenerating Prisma Client on Windows.

## Operation

- Select a start date and shift to see availability for the full 15 calendar days. Yellow requests allow competition. Only approval reserves seats. Each mobile can have one pending request. Overlapping active courses for the same number are refused at approval.
- Click or tap the profile icon three times within 1.2 seconds, select Admin Login, then use Settings to publish the real school contact number, address, fees and HTTPS logo URL. The car icon is a generic interface symbol.
- Review requests and confirm the preferred or revised date and time. Approval creates a student record for that course, 15 reservations and 15 attendance rows in a single transaction. Student IDs are per approved course. Dashboard totals count these records. Students can switch between records matching their registered name and number.
- See My Details matches the full name and registered mobile number against the database. Anyone who knows both can view the profile, edit personal details and check in during a scheduled slot. Registered mobile numbers cannot be changed through self-service.
- An approved student can mark the next pending session at any time, including before the first scheduled date. One entry is allowed per registered mobile per calendar day in India. Unmarked sessions expire at midnight after their scheduled day. The database records the timestamp, and a trigger prevents later changes or deletion. Check-ins are self-reported. Expiration runs every 30 seconds and on protected requests, so a sleeping service catches up when accessed. After the reserved dates end, missing sessions can be made up with daily entries without booking extra slots. Admins can check Present under All Students → View Student for any upcoming, pending or absent day of an active course. Each mark is timestamped, audited and locked. The daily limit applies only to student self-checks. The 15th present session completes the course and issues one printable ₹4,000 bill. Bills do not record payment.
- Changing a slot affects future sessions from the effective date. Cancellation releases only sessions that have not started. Archived profiles remain available through the Archived filter. Student profiles refresh every five seconds and admin lists every 15 seconds.
- Calendar dates are ISO date strings, and times are local HH:mm values. Instants use UTC through Prisma with timestamptz for check-in. Asia/Kolkata uses UTC+05:30. Schedule changes acquire a PostgreSQL transaction advisory lock and a partial unique index enforces single occupancy. Use migrations, as db push alone omits the triggers and partial indexes.

## Verification

```powershell
npm run build
npm test
$env:UI_TEST = '1'
npm test
Remove-Item Env:UI_TEST
```

The API tests require a loopback PostgreSQL URL and create and remove a random isolated schema. They cover authentication, concurrent approvals, rejection, 15 days, profile isolation and edits, mismatched name and phone rejection, attendance, immutability, schedule changes, expiration, blocks, archives, cancellation, settings and logout. Time-sensitive tests move synthetic rows across dates. The optional Playwright run uses installed Edge on port 5187, captures desktop and mobile screenshots under .local and walks through student registration, database lookup, staff approval and the admin navigation at 390 px. Set BROWSER=chrome to use installed Chrome instead. These checks do not test the cloud deployment.

## Deployment

1. Provision a separate Neon PostgreSQL database and keep its TLS connection string secret. Use a direct connection for migrations. Enable backups and test restoration before processing student data.
2. Create a Render Node web service from this repository with Node 22.12+ or 24. Build with `npm ci --include=dev && npm run setup` and start with `npm start`. For stronger separation, run migrations and seeding as a release job with a migration role, build with `npm ci --include=dev && npx prisma generate`, and use a limited runtime database role. Set the health path to /api/health.
3. Set DATABASE_URL, NODE_ENV=production, WEB_ORIGIN to the exact HTTPS Vercel origin without a trailing slash on Render. Keep secrets off Vercel. Configure PROXY_HOPS only after verifying the trusted proxy chain and preventing clients from bypassing it. Check that rate limiting distinguishes client IPs. Use one API instance with the in-memory IP limiter or install a shared limiter before scaling out. Run `npm run admin` once against the production database in a trusted terminal.
4. Copy vercel.example.json to vercel.json and replace YOUR-SERVICE with the Render hostname prefix. Deploy to Vercel using `npm ci --include=dev`, `npm run build` and output directory dist. The rewrite keeps requests same-origin for the HTTP-only session cookie. Use the stable frontend domain for WEB_ORIGIN and redeploy the API if it changes.
5. Verify the health route, cookie forwarding, origin rejection, student lookup, admin login, block and unblock, and competing approvals on staging. Confirm a completed record survives a restart. Configure monitoring and an appropriate retention policy for personal data, CSV downloads, audit records and backups.

The admin dashboard currently loads all course histories. Measure response size and add server pagination before operating at large volumes. Keep dependency overrides under review when updating Prisma.

See [API.md](API.md) for request formats.
