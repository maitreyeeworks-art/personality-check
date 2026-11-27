# Personality Profile Assessment

A privacy-conscious, original work-style reflection questionnaire. It explores broad
self-reported tendencies and preferences; it does not reproduce licensed assessment
items or issue a four-letter personality type.

## Requirements

- Node.js 20.19+ (Node 24 is supported) and npm
- Windows, macOS, or Linux

## First-time setup

From this folder:

```powershell
npm install
Copy-Item .env.example .env
```

Edit `.env` and set a unique administrator email and strong password. Generate a
JWT secret rather than using the example value:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Set `JWT_SECRET` to the generated value. The `.env` file is ignored by git. The
SQLite database is created and migrated automatically on first startup; the admin
account is created once from `ADMIN_EMAIL` and `ADMIN_PASSWORD`.

## Run the app

```powershell
npm run dev
```

- Web app: <http://localhost:5173>
- Admin: <http://localhost:5173/admin/login>
- API: <http://localhost:3001/api/questions>

The client dev server proxies `/api` requests to Express. In production, build the
client with `npm run build`, serve `client/dist` from your preferred static host, and
set `CLIENT_ORIGIN` to that exact origin. Run the API with `npm run start --workspace server`, setting `NODE_ENV=production` so the admin
cookie is marked `Secure` behind HTTPS.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `PORT` | Express port (default `3001`) |
| `CLIENT_ORIGIN` | Exact allowed browser origin (default `http://localhost:5173`) |
| `JWT_SECRET` | At least 32 characters; used to sign the eight-hour admin session |
| `ADMIN_EMAIL` | Email for the first admin account |
| `ADMIN_PASSWORD` | Initial admin password (bcrypt cost 12); change it after setup |
| `DATABASE_PATH` | SQLite file path (default `./server/data/assessment.sqlite`) |
| `NODE_ENV` | Set to `production` to enable secure cookies |

## Demo data, tests, and build

```powershell
npm run seed
npm test
npm run build
```

The seed command adds 20 fictional respondents to the configured database. It may
be run again to add another set of 20. Keep demo data out of production databases.

## Netlify + Fly.io deployment

Deployment configuration is included in `netlify.toml`, `Dockerfile`, and `fly.toml`.
The Netlify build publishes the React app and proxies `/api/*` requests to the Fly.io
API. The Fly.io app uses a persistent volume mounted at `/data` for SQLite.

1. Push this repository to GitHub and import it as a new Netlify site. The proposed
   Netlify site name is `personality-profile-assessment`; if Netlify assigns another
   site URL, update the Fly.io `CLIENT_ORIGIN` secret to that exact HTTPS origin.
2. Install and authenticate the Fly.io CLI. Create the app and its persistent volume
   in the region configured in `fly.toml` (`iad` by default):

   ```sh
   fly auth login
   fly apps create personality-profile-assessment-api
   fly volumes create assessment_data --region iad --size 1 --app personality-profile-assessment-api
   ```

3. Configure these Fly.io secrets before deploying:

   ```sh
   fly secrets set \
     ADMIN_EMAIL="your-admin-email" \
     ADMIN_PASSWORD="a-long-unique-initial-password" \
     JWT_SECRET="$(openssl rand -hex 32)" \
     CLIENT_ORIGIN="https://personality-profile-assessment.netlify.app" \
     --app personality-profile-assessment-api
   fly deploy --app personality-profile-assessment-api
   ```

4. If the Fly app name or Netlify site URL differs, update the corresponding API
   redirect in `netlify.toml` and the `CLIENT_ORIGIN` Fly secret, then trigger a new
   Netlify deploy. Change the initial admin password from the protected admin page.

Use persistent volume backups and review current Netlify/Fly.io pricing and regional
availability before deploying. Do not put production secrets in Git or Netlify build
logs.

## Assessment and scoring

The API serves the current original question set from `server/data/questions.json`.
Its current distribution is:

- 60 five-point Likert statements across five broad traits and five work-style traits
  (six per dimension, including three reverse-scored items)
- 16 paired preference prompts across four continua
- 14 team contribution scenarios
- 10 planning-horizon scenarios

Scoring is server-side. Trait and preference dimensions are reported as percentages;
preference results describe the share toward the second statement and are not combined
into a type. Team role percentages show the share of scenario choices. Complexity is a
self-reported planning horizon, not an ability measure. A high or low result is not good
or bad. Stored results include `scoring_version` alongside the original answers and
computed scores. Previous question sets remain available in the admin and CSV using
their stored scores; they are not automatically recomputed.

## Privacy and security

- The consent checkbox is required before the questionnaire starts. Answers and progress
  are kept in the browser tab's `sessionStorage` until submission; the server stores only the
  respondent's name or alias, answers, computed scores, and timestamps.
- No analytics trackers or external font requests are used.
- Admin passwords use bcrypt cost 12. Admin sessions use an HTTP-only, SameSite Strict
  cookie. Login attempts are limited to five unsuccessful attempts per IP per 15 minutes.
- Helmet security headers, exact-origin credentialed CORS, parameterized SQLite queries,
  and Zod input validation are enabled.
- Respondents can request deletion from their saved result. Administrators can review
  the request and delete a record from its profile page.
- `server/data/assessment.sqlite`, local secrets, and build output are git-ignored.

## Project layout

```text
client/                 React, Vite, TypeScript, Router, CSS, Vitest
server/
  data/questions.json   Current original question bank
  data/questions.v1.json Archived question set used for legacy demo profiles
  data/migrations/      SQLite schema migration
  app.cjs               Express API, validation, authentication
  scoring.cjs           Pure scoring functions
  scripts/seed-demo.cjs 20-profile demo-data generator
```
