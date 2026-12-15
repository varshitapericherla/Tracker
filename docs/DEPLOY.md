# Putting Tracker online

What runs where:

| Piece | Service | Cost | Notes |
|---|---|---|---|
| Database (PostgreSQL) | Neon, free plan | ₹0, no card | Sleeps after 5 min idle, wakes in under a second. 1 GB. |
| API (Spring Boot) | Render web service, free | ₹0 | https://tracker-api-y0e0.onrender.com · would sleep after 15 min idle, so `.github/workflows/keep-awake.yml` pings it every 10 min. 512 MB RAM. |
| Web app (iPhone home-screen app) | Render static site, free | ₹0 | https://tracker-app-sd15.onrender.com · same React Native code, exported for the web. |
| AI relay | Cloudflare Worker, free | ₹0 | Gemini refuses Render's Singapore region, so AI calls go through `relay/` (see relay/README.md). |
| Android app (APK) | Expo EAS Build, free | ₹0 | Up to 15 Android builds; slow queue at busy times. |

Secrets (database password, JWT secret, Gemini key) live only in the Render dashboard,
never in git.

## 1. Database: Neon
1. Sign up at https://neon.com (no card needed).
2. Create a project: name `tracker`, region **AWS Asia Pacific (Singapore)**.
3. Link it locally with `neon init` (writes the connection strings to `.env.local`, git-ignored).

## 2. Code: GitHub
1. Create an **empty** public repository at https://github.com/new (no README, no .gitignore).
2. Push this project to it (`git remote add origin …` then `git push -u origin main`).

## 3. API and web app: Render
1. Sign up at https://render.com with your GitHub account.
2. **New → Blueprint**, pick the repository. Render reads `render.yaml` and proposes
   `tracker-api` and `tracker-app`.
3. Fill in the values it asks for:
   - `DATABASE_URL` = Neon's direct connection string (`DATABASE_URL_UNPOOLED` in the
     git-ignored `.env.local` that `neon init` wrote, or Neon console → Connect with pooling off)
   - `GEMINI_API_KEY` = your Gemini key
   - `CORS_ORIGINS` = the web app address, `https://tracker-app-sd15.onrender.com`
   - `EXPO_PUBLIC_API_URL` = the API address, e.g. `https://tracker-api-y0e0.onrender.com`
   (Render shows each service's address once it's created; if they differ from the examples,
   update these two values and redeploy.)
4. Check `https://<api address>/api/ping` returns `{"status":"ok"}`.

## 4. Android APK: EAS
1. Sign up at https://expo.dev.
2. In `mobile/`: `npx eas-cli@latest login`, then `npx eas-cli@latest init` (links the project).
3. Put the API address in `mobile/eas.json` → `build.preview.env.EXPO_PUBLIC_API_URL`.
4. `npx eas-cli@latest build -p android --profile preview`
5. When it finishes, open the build link on an Android phone and install (allow "install unknown apps").

## 5. iPhone: home-screen app
1. Open the web app address in **Safari**.
2. Share → **Add to Home Screen**. It gets the bot icon and opens full screen.

A real iPhone app (TestFlight / App Store) needs the Apple Developer Program ($99/year);
the same code builds it with `eas build -p ios` once you have that.
