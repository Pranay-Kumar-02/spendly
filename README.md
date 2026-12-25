# Spendly

Spendly keeps track of spending, budgets, bills and savings goals in rupees. Its home page answers one question first: how much is safe to spend today, after the budget, the bills and the subscriptions that are still to come this month.

It runs in the browser, can be installed on a phone or computer, and has an Android version.

**Website:** https://spendly-eosin.vercel.app

![The home page on a computer, with made-up data](screenshots/home.webp)

| Home | Reports | Bills | Light |
| --- | --- | --- | --- |
| ![Home on a phone](screenshots/phone-home.webp) | ![Reports on a phone](screenshots/phone-reports.webp) | ![Bills on a phone](screenshots/phone-bills.webp) | ![Light background](screenshots/phone-light.webp) |

All pictures show made-up data.

## What it does

- **Expenses and income:** add, change, delete and undo, search, filter by month and category.
- **Budget:** one amount for the month and a limit for each category. Home and Reports use the same numbers.
- **Bills, credit cards and subscriptions:** shown three days before they are due. A subscription payment is added to the expenses once, on its day.
- **Goals, emergency fund and net worth.**
- **Reports:** by week, month, year or any dates, with export to Excel and CSV, and printing.
- **Bank statements:** reads a CSV file on the device, guesses categories and leaves out payments that are already recorded.
- **Calculators:** loan and EMI, SIP, GST, and income tax for both regimes.
- **Advisor:** answers common questions from your own figures on the device. An AI can be asked as well, but only after you allow it, and it gets monthly totals, never single entries.
- **Works without a connection:** what was loaded stays readable, and new entries are sent later, once.
- **PIN lock** on each device, dark and light, six colours.
- **Languages:** English is complete. Thirteen others are partly translated; Settings shows how much.

The tax page is for people under 60 who live in India and have ordinary income. It is a guide, not tax advice.

## How it is built

| Part | With |
| --- | --- |
| Interface | React, Vite, GSAP, Lenis, Three.js |
| Sign-in and database | Supabase (Postgres with row-level security) |
| AI advisor | A Vercel function that keeps the key on the server, and a free model from OpenRouter |
| Android | Capacitor |

Amounts are added up in whole paise and days are kept as plain dates, so no sum depends on rounding or on the time zone.

```
api/        server functions: the advisor and a health check
dev/        a local stand-in for Supabase, made-up data, and the browser checks
src/lib/    sums and dates, without any interface
src/data/   loading, saving and the offline queue
src/ui/     parts that pages share
src/pages/  one file for each page
supabase/   the database, with its access rules
```

## Run it on your computer

You need Node.js 22 or newer.

```
npm ci
npm run dev
```

This uses the online database. To work with a local one instead, run `npm run dev:backend` in a second window and start the site with `VITE_SUPABASE_URL=http://127.0.0.1:54321`.

To use your own Supabase project, run the file in `supabase/migrations` in its SQL editor and put the address and the public key in `.env` (see `.env.example`). The AI advisor needs `AI_API_KEY` on the server; without it, everything else works.

## Checks

```
npm run lint
npm test              # sums, dates, tax, database rules, offline queue, advisor
npm run check:use     # uses the site in Chrome like a person: 17 tasks from start to end
npm run check:pages   # opens every page in four sizes and looks for errors and hard to read text
```

The last two need Chrome. All of them use made-up data and a local database.

## Android

`npm run app:sync` puts the site into the Android project (this step needs Node 24). The app runs on Android 8 and newer. The **Android app** workflow on GitHub builds the APK. Without a signing key it makes a test version. Each test version is opened on two virtual phones first. For a release, its owner stores the key as the secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD`. The key must never be in the repository.

## Credits

Made by [Pranay Kumar Vonamala](https://github.com/Pranay-Kumar-02). The light on the 3D card is the HDRI "Studio Small 09" from [Poly Haven](https://polyhaven.com) (CC0). The typeface is Anek by Ek Type (OFL).
