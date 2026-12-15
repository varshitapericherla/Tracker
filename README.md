# Tracker (working name)

A calm, fast expense tracker for Android: log an expense in about 3 seconds, see where your money goes, set category limits, import your old CSV history, and later track investments and ask AI about your spending.

- Plan & decisions: [docs/PLAN.md](docs/PLAN.md)
- Design mockups: https://claude.ai/artifact/EHFFQ3yEBx5GTXpewsnX5B

## Project layout

```
mobile/    React Native app (Expo SDK 58, Expo Router, TypeScript)
backend/   REST API (Spring Boot 4.2, Java 25, PostgreSQL, Flyway)
docs/      Plan and notes
REF/       Reference screenshots + sample CSV (local only, git-ignored)
```

## Run it locally

### Requirements
- Node.js 26 LTS, Java 25 (Temurin), PostgreSQL 18
- On your phone: the **Expo Go** app (Play Store)

### Mobile app
```powershell
cd mobile
npm install
npx expo start          # scan the QR code with Expo Go
npx expo start --web    # or open it in the browser
```

### Backend
Secrets go in `backend/.env` (git-ignored):
```
DB_URL=jdbc:postgresql://localhost:5432/tracker
DB_USER=tracker
DB_PASSWORD=<your local password>
```
Then:
```powershell
cd backend
.\mvnw.cmd spring-boot:run   # API on http://localhost:8080
.\mvnw.cmd test              # run tests
```
Check it's alive: http://localhost:8080/api/ping

## API
All `/api/**` calls except auth and ping need `Authorization: Bearer <token>`.

| Method & path | What it does |
|---|---|
| `POST /api/auth/signup`, `POST /api/auth/login` | Returns `{ token, user }` (token valid 180 days). Sign-up creates 11 starter categories. |
| `POST /api/auth/refresh` | Swaps a valid token for a fresh one; the app calls it on open so people stay signed in |
| `GET/PATCH /api/me` | Profile, monthly budget, cycle start day, theme, accent |
| `GET/POST /api/categories`, `PATCH/DELETE /api/categories/{id}` | Categories; delete only works when empty |
| `PUT /api/categories/order` | Reorder (`{ ids: [...] }`) |
| `POST /api/categories/{id}/merge-into/{targetId}` | Move all entries, remove the old category |
| `GET/POST /api/transactions`, `GET/PATCH/DELETE /api/transactions/{id}` | Entries; `clientId` makes saves duplicate-proof |
| `POST /api/transactions/move`, `POST /api/transactions/delete` | Move selected entries to a category (`{ ids, categoryId }`) or delete them (`{ ids }`) |
| `POST /api/import/preview` | Read a Tappy-format CSV (`{ csv, tz }`): row count, dates, CSV categories with suggested matches, likely duplicates, unreadable rows |
| `POST /api/import` | Import with a category mapping (`{ fileName, csv, tz, mapping }`); skips entries already in History |
| `GET /api/import/batches`, `DELETE /api/import/batches/{id}` | Past imports; delete = undo (removes that import's entries) |
| `GET /api/export?tz=Asia/Kolkata` | All entries as CSV, same format as Tappy |
| `GET /api/backup`, `POST /api/backup/restore` | Full backup as JSON (profile, categories, entries with tags, habits and their days); restoring skips what's already there |
| `GET/POST /api/habits`, `PUT/DELETE /api/habits/{id}`, `POST /api/habits/reorder` | Habits with today's state, streaks and month % (money habits are worked out from entries) |
| `PUT /api/habits/{id}/log`, `GET /api/habits/{id}/history?from&to` | Set a day's tick / count / skip; day-by-day states for the calendar |
| `GET /api/ai/status` | Whether AI is on, and today's AI requests used / daily limit |
| `POST /api/ai/parse` | Type-to-add: `{ text, tz }` → a filled-in entry to check (nothing is saved) |
| `GET /api/ai/review?date=YYYY-MM-DD&tz=…` | Monthly review (saved once written; `refresh=true` rewrites, `generate=false` only returns a saved one) |
| `POST /api/ai/ask` | Ask my money: `{ question, tz, history }`; the AI reads your numbers through tools on the server |
| `GET /api/insights?period=MONTH&date=YYYY-MM-DD&tz=Asia/Kolkata` | Spent, budget left, safe-to-spend/day, by category (with limits), by tag, owed to you |

## AI (optional)
AI uses Google Gemini's free tier. Without a key, AI is simply off and everything else works.
1. Create a key at https://aistudio.google.com/apikey (your own Google account).
2. Add it to `backend/.env`: `GEMINI_API_KEY=...` (optional: `GEMINI_MODEL`, default `gemini-3.5-flash-lite`; `AI_DAILY_LIMIT`, default 30 per person per day).
3. Restart the backend.

Free tier note: Google may use what is sent (questions, category totals, and for "Ask my money" the entries it looks up, with notes) to improve its products.
Simple type-to-add like "250 uber yesterday" is read on the phone and never uses AI.

## Phases
0. Setup ✅ · 1. Core (login, log, history, insights, limits, merge) ✅ · 2. CSV import/export, move/swipe/drag, offline queue ✅ · 3. AI (type-to-add, monthly review, ask my money) ✅ · 4. Investments · 5. Ship
