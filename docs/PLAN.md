# Expense Tracker — Project Plan

> Working name: *(not chosen yet)*. Inspired by Tappy's speed and calm UI, with our own look and extra features.

## 1. Guiding principles
1. **Logging an expense must take about 3 seconds.** Saving updates the screen instantly and syncs in the background, so slow free hosting or bad network never slows you down.
2. **Clean and uncluttered.** Every screen has one job. Extra features stay out of the way until you need them.
3. **Your categories, your way.** Nothing is hard-coded: rename, merge, move entries, set limits, reorder.
4. **Never lose history.** Old CSVs import straight into History, and you can always export.

## 2. Tech stack
| Part | Choice | Why |
|---|---|---|
| Mobile app | **React Native + Expo** (TypeScript) | Same React you already know, but it builds a **real Android app (APK)**. iOS later from the same code. |
| Backend | **Spring Boot 4** (Java 25 LTS) | You know it. Latest stable versions. Clean REST API. |
| Database | **PostgreSQL** | Free hosted options exist (e.g. Neon / Supabase). |
| Auth | Spring Security + JWT | Other people can sign up and get their own data. |
| AI | **Spring AI** | One config line switches AI provider (free tier for dev, paid later if needed). |
| Charts | react-native-gifted-charts / victory-native | Donut chart + bars. |
| Hosting | Free tier (e.g. Render / Koyeb for backend) | Fine to start; the app hides cold-starts with instant local saves. |

**Architecture:** one Spring Boot app split into clean modules (`auth`, `category`, `transaction`, `analytics`, `importexport`, `ai`, later `portfolio`). Once it works, we pull one module (AI or portfolio) out into its own service to show microservices on the CV, without paying that complexity on day 1.

## 3. Look & feel (different from Tappy)
Mockups: https://claude.ai/artifact/EHFFQ3yEBx5GTXpewsnX5B
- **Dark mode (default): Midnight + Lime.** Background `#0E1014`, cards `#191C22`, text `#F2F4F7`, muted `#9AA1AD`, single accent **lime `#D7F56B`** (text on lime `#14170A`).
- **Light mode:** off-white `#F6F7F3`, white cards, near-black `#15181D` buttons with lime text.
- **Optional accent:** Lavender (`#B9A8FF` dark / `#5B47C9` light), chosen in Settings › Accent colour.
- Everything else stays neutral; category colours appear only in charts and bars. Emojis sit on neutral circles.
- Rounded "pill" chips, soft cards, one friendly rounded font (e.g. Plus Jakarta Sans / Nunito).
- Bottom nav: a **floating pill bar with a sliding highlight** (it glides to the active tab; you can also swipe between screens): **History · Insights · Home · Invest · Me**, with Home in the middle. Settings & account live under Me. Need/Want/Growth/Invest is chosen right after picking a category (not a separate row). Categories are one scrollable row. One accent colour per theme; palette still being chosen (lime / lavender / sage).
- Insights gets a **donut (pie) chart** on top, with the category list + progress bars below.
- Home differs from Tappy: budget ring + greeting on top, a **Spent / Received** switch instead of a Credit button, categories as 2-row emoji tiles instead of one pill row.

## 4. Screens (Phase 1–2)
1. **Home (log an expense):** budget ring, Spent / Received switch, big ₹ amount, 2-row emoji category tiles, Today / Yesterday / Pick date, + note, number pad, and an optional **N · W · G · I** tag row (tiny coloured letter pills: Need, Want, Growth, Invest). Save.
2. **History:** grouped by day with day totals, filters Today / Week / Month / All / custom range, search notes, swipe → Edit / Delete, footer "₹spent of ₹budget".
3. **Insights:** Week / Month / Year; Spent and Budget left cards; "On pace for ₹X vs ₹Y last month"; donut chart; category rows showing **spent vs that category's limit**; N/W/G/I split.
4. **Category detail** (tap a category in Insights): emoji, total, entry count, list of entries for that period, limit progress.
5. **Settings:** currency, monthly budget, cycle start day, theme, categories (add / edit / reorder / **limit** / **merge** / delete), import CSV, export CSV, account.
6. **Onboarding:** pick a starter set of categories (or start empty), set budget.

## 5. Categories
Names stay short (one word where possible). **Any emoji and any name** can be used: full emoji keyboard plus a custom name.

**Default set** (already there on first launch, all editable/deletable):
🍔 Food · 🛒 Groceries · 🚕 Transport · 🚆 Travel · 🧾 Bills · 🛍️ Shopping · 💊 Health · 🎉 Fun · 🧴 Personal · 🏠 Rent · 📦 Misc

**Suggestions** (shown as dotted-outline tiles; one tap adds them, otherwise they stay hidden):
🎁 Gifts · 👨‍👩‍👧 Family · 📚 Learning · 🔁 Subscriptions · 🤝 Owe me

**Owe me is optional.** Only when the user adds it does it behave as a *Lending* category: + = you paid for someone, − = they paid you back; it shows "Pending to get back: ₹X" and doesn't count as spending. Who owes you stays in the note.
(Phase 4 adds an optional *Investment* type for SIPs.)

Each category has: name, emoji, colour, optional **monthly limit**, optional **default tag** (e.g. Learning → Growth), and sort order.

**Editing tools:**
- **Rename / change emoji or colour:** history updates automatically (entries point to category IDs, not names).
- **Merge A into B:** all of A's entries move to B, then A is removed. Shows a preview ("23 entries will move") first.
- **Move entries:** select entries in History → move to another category (useful to split one category into two).

## 6. CSV import / export
Tappy format (confirmed from the real export):
```
Date,Time,Category,Amount,Currency,Note
2026-12-02,09:09,"Monthly",139.00,INR,"Spotify"
```
- Negative amount = credit (refund or money back).
- **Import flow:** pick file → preview rows → **map each CSV category** to an existing one or "create new" (emoji/colour suggested) → import.
- **Duplicate check:** rows with the same date + time + amount + category + note are skipped, so importing the same file twice is safe.
- Every import is saved as a **batch**, so a whole import can be **undone** in one tap.
- Export uses the same format, so our own exports can be re-imported.
- Imported entries look exactly like normal entries in History and Analytics.

## 7. Data model (first version)
```
users(id, email, password_hash, name, currency, monthly_budget, cycle_start_day, theme, created_at)
categories(id, user_id, name, emoji, color, type[EXPENSE|LENDING|INVESTMENT],
           monthly_limit, default_tag, sort_order, archived, created_at)
transactions(id, user_id, category_id, amount, occurred_at, note,
             tag[NEED|WANT|GROWTH|INVEST|null], source[MANUAL|IMPORT|AI],
             import_batch_id, client_id, created_at, updated_at)
import_batches(id, user_id, file_name, rows_imported, rows_skipped, created_at)
```
`client_id` is generated on the phone so offline saves can't create duplicates when they sync.

## 8. AI features (Phase 3)
1. **Type-to-add:** "250 uber yesterday" → ₹250, Daily Transport, yesterday. A simple built-in parser handles easy cases for free; AI is only called when the parser isn't sure.
2. **Monthly review:** a short, honest summary: where money went, Need vs Want vs Growth, category limits crossed, one suggestion.
3. **Ask my money (agent):** chat like "Food in Oct vs Nov?". The AI calls our own backend tools (`getSpendByCategory`, `getTransactions`, `compareMonths`) and answers from real numbers.
4. *(Later)* **MCP server:** expose the same tools so Claude Desktop can talk to your tracker.

**Provider (decided):** Google Gemini free tier via its Interactions API, called with plain HTTP behind an `AiClient` interface (`gemini-3.5-flash-lite` by default). The plain-HTTP client replaced the earlier Spring AI idea so the tool-calling loop is visible in our own code.

**Cost control:** free-tier AI provider during development; per-user daily limit on AI calls; AI features are optional and the app works fully without them.

## 9. Investments (Phase 4)
- Holdings: mutual funds (scheme, units, avg NAV), stocks (symbol, qty, avg price), SIPs (amount, date, fund).
- Add by hand or import a Zerodha Console holdings CSV.
- Mutual fund NAV auto-updates daily from AMFI's free NAV file.
- SIP payments are logged as **Investment** type, so the budget shows "spent ₹X · invested ₹Y".
- Tracking only: no buying or selling inside the app.

## 10. Phases
| Phase | What you get |
|---|---|
| **0. Setup** | Folders, Expo app running on your phone, Spring Boot + Postgres running locally, theme tokens. |
| **1. Core** ✅ | Sign up/login, categories (add/edit/reorder/merge, suggestions incl. Owe me as Lending), Home keypad with tag pop-up, History (edit/delete), Insights with donut + limits + N/W/G/I split, category detail, budget & cycle day, theme/accent saved to account. |
| **2. Your extras** ✅ | CSV import (with mapping, dedupe, undo) & export, move selected entries, offline save queue, swipe-to-edit/delete, drag-to-reorder. |
| **3. AI** ✅ | Type-to-add, monthly review, Ask my money. |
| **4. Investments** | Holdings, SIPs, MF NAV updates. |
| **5. Ship & polish** | Host backend, build APK, share link / Play Store, extract one microservice, MCP server. |

## 11. Folder structure
```
TRACKER/
├─ REF/        reference screenshots + sample Tappy CSV
├─ docs/       this plan and later docs
├─ mobile/     React Native (Expo) app
└─ backend/    Spring Boot app
```
