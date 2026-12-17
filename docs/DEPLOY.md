# Putting Tracker online

What runs where:

| Piece | Service | Cost | Notes |
|---|---|---|---|
| Database (PostgreSQL) | Neon, free plan | ₹0, no card | Sleeps after 5 min idle, wakes in under a second. 1 GB. |
| API (Spring Boot) | Render web service, free | ₹0 | https://tracker-api-y0e0.onrender.com · would sleep after 15 min idle, so the Cloudflare relay pings it every 10 min (cron in `relay/wrangler.toml`; GitHub's `keep-awake.yml` is a backup but only runs a few times a day). 512 MB RAM. |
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

### Android updates without reinstalling
The APK checks for an over-the-air update each time it opens (expo-updates, channel `preview`).
For changes to screens, text and logic, publish an update instead of building a new APK:
```powershell
cd mobile
npx eas-cli update --channel preview --environment preview --message "What changed"
```
People get it the next time they open the app (it applies on the following open).
The live API address comes from the EAS "preview" environment variable `EXPO_PUBLIC_API_URL`
(set on expo.dev). Without it the update would point at localhost and the app couldn't reach
the server, so after publishing, check `mobile/dist/_expo/static/js/android/*.hbc` contains
`tracker-api-y0e0.onrender.com`.
A **new APK is still needed** when native things change: a new native package (like notifications),
the app name or icon, permissions, or an Expo SDK upgrade. Then bump `version` in `app.json`
(updates only reach builds with the same version) and build again.

## 5. iPhone: home-screen app
1. Open the web app address in **Safari**.
2. Share → **Add to Home Screen**. It gets the bot icon and opens full screen.

A real iPhone app (TestFlight / App Store) needs the Apple Developer Program ($99/year);
the same code builds it with `eas build -p ios` once you have that.
