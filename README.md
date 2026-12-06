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
| `POST /api/auth/signup`, `POST /api/auth/login` | Returns `{ token, user }` (token valid 30 days). Sign-up creates 11 starter categories. |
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
| `GET /api/insights?period=MONTH&date=YYYY-MM-DD&tz=Asia/Kolkata` | Spent, budget left, safe-to-spend/day, by category (with limits), by tag, owed to you |

## Phases
0. Setup ✅ · 1. Core (login, log, history, insights, limits, merge) ✅ · 2. CSV import/export, move/swipe/drag, offline queue ✅ · 3. AI · 4. Investments · 5. Ship
