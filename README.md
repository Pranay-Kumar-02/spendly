# Spendly

Spendly keeps track of spending, budgets, bills and savings goals in rupees. Its home page answers one question first: how much is safe to spend today, after the budget, the bills and the subscriptions that are still to come this month.

Write or say `chai 20, auto 150, kal Swiggy 340` in English, Hindi, Telugu or a mix, and it becomes three entries to check. A small model made for Spendly finds the categories on your own device: no online AI service and no AI key.

**Website:** https://spendly-ai.vercel.app

What each version brings is in [CHANGELOG.md](CHANGELOG.md).

![The home page on a computer, with made-up data](screenshots/home.webp)

| Home | Tell Spendly | Will my money last? | Reports |
| --- | --- | --- | --- |
| ![Home on a phone](screenshots/phone-home.webp) | ![One line became three entries to check](screenshots/phone-tell.webp) | ![The forecast of the month](screenshots/phone-advisor.webp) | ![Reports on a phone](screenshots/phone-reports.webp) |
| **Bills** | **Hindi** | **Telugu** | **Dark** |
| ![Bills on a phone](screenshots/phone-bills.webp) | ![Home in Hindi](screenshots/phone-hindi.webp) | ![Home in Telugu](screenshots/phone-telugu.webp) | ![Dark mode](screenshots/phone-dark.webp) |

All pictures show made-up data.

## Get it

| On | How |
| --- | --- |
| Any browser | Open the [website](https://spendly-ai.vercel.app) and make an account |
| Android | Open the website in Chrome, tap the three dots, then **Add to home screen** and **Install** |
| Android, as a file | Appears under **Phone app** on the website and in [Releases](https://github.com/Pranay-Kumar-02/spendly/releases) once the first version, 2.0.0, is published. For Android 8 and newer |
| iPhone, iPad | Open the website in Safari, tap **Share**, then **Add to Home Screen** |
| Computer | Open the website in Chrome or Edge and choose **Install** |

The Android app from the file says when a newer version is ready.

## What it does

- **Welcome guide:** four short questions for a new account (language, income, budget, what to use). Home then shows only what was chosen. Skip it, or open it again in Settings.
- **Home-screen widget:** in the Android app, see what is safe to spend today and write down an expense without opening Spendly. What you type there joins your entries when Spendly opens. The amount can be hidden, and is hidden at first if you use a PIN.
- **Tell Spendly:** write or say `chai 20, auto 150, kal Swiggy 340` and get three entries to check and save. English, Hindi, Telugu and mixed, in both scripts. It runs on the device, also offline, and learns from the entries you save.
- **Scan a bill:** take a photo of a printed bill, or choose a picture, and shop, amount, date and category are filled in. The photo stays beside the form to compare, and is neither stored nor sent. Handwritten bills mostly don't work.
- **Ask anything:** `How much did I spend on Swiggy last month?`, `who owes me`, `is mahine kitna kharcha hua`. Typed or spoken, answered on the device from your own entries, with the days and entries behind the answer.
- **My accounts:** what is in the bank, in cash and in the wallet, and all together. An entry with an account changes its balance, and so does a bank message that names the balance. Moving money between accounts counts as neither spent nor earned. Spendly never connects to your bank.
- **Share a bank message:** share, or paste, one SMS and check the entry it becomes. Codes, failed payments and reminders give no entry.
- **A warning before the money runs out:** Home and Alerts name the day, and how much less a day would keep the budget. The Android app says it once a month, also when you don't open it.
- **Split bills:** share a dinner or a trip with friends, see who still owes you, send a reminder, and tick it off. Only your own share counts as your expense.
- **Lent and borrowed money** waits beside the shared bills, with part payments, and counts neither as an expense nor as income.
- **Usual entries with one tap:** what you often buy for the same price, the likeliest at this hour first. A note appears when the same amount is recorded already, or looks like a zero too many.
- **A budget suggested from your last months,** which you can change before you use it.
- **Loans:** see what a little more each month saves in interest and time.
- **Payments that come back every month** are found in your expenses, with a note when the price went up, and become a subscription with one tap.
- **Your last week:** what you spent compared with the week before, on Home from Monday to Wednesday and always in the weekly report.
- **Payments from notifications:** a second edition of the Android app can read the payment notifications of your SMS, bank and UPI apps, if you switch that on. Clear payments are added, the rest waits on Home. The website and the usual app cannot do this. See [Two editions](#two-editions).
- **Will my money last?** What the month will probably cost, with a low and a high estimate, and the day the budget would run out.
- **Can I afford it?** Now, from savings, later, or in instalments, worked out from your own entries on the device.
- **Expenses and income:** add, change, delete and undo, search, filter by month and category.
- **Budget:** one amount for the month and a limit for each category. Home and Reports use the same numbers.
- **Bills, credit cards and subscriptions:** shown three days before they are due. A subscription payment is added to the expenses once, on its day.
- **Goals, emergency fund and net worth.**
- **Reports:** by week, month, year or any dates, with export to Excel and CSV, and printing.
- **Bank statements:** reads a PDF, also one with a password, or a CSV file on the device. It compares every amount with the balance in the statement, guesses categories, and leaves out payments that are already recorded. Scanned pages don't work.
- **Trips and events:** give a holiday, a wedding or a festival its own budget. New expenses join it while it runs, and Home shows what is left for each day.
- **Family budget:** parents, partners or flatmates share one budget, each on their own phone. They join with a code, and everybody decides which of their expenses the others see: one by one, or whole categories. Nothing else is shared.
- **Dearer than usual:** an alert when a bill is clearly higher than the others, or when a payment with a fixed price costs more. It needs at least three earlier payments to compare with, and stays silent when the same time of the last year was as high.
- **Free trials:** note the last day, and Spendly reminds you three days and one day before you would have to pay.
- **Milk, maid and more:** tap only the days somebody did not come. Spendly works out what to pay at the end of the month, and sets the money aside until it is paid.
- **Money calendar:** the whole month at a glance, with what each day cost and what is still to be paid.
- **Vehicles and fuel:** the real mileage from one full tank to the next, what a kilometre costs, and a note when the next service is close.
- **Shopping list:** write or paste `milk 2, atta 5 kg`, tick things in the shop, and add them as one expense. It remembers prices, learns how long things last, and can be sent to someone.
- **Wish list:** wait a few days before buying, see whether the price fits, and what you kept by not buying.
- **Refunds:** money that a shop will pay back waits on its own, and an alert says when it is late.
- **Rent receipts and HRA:** receipts for your employer as a PDF, and an estimate of the tax-free part. The landlord's details stay on the device.
- **Your own categories:** add Pets, Temple or anything else while you add an expense, give it a limit, rename it, or join two into one.
- **Payday plan:** from one salary to the next: what is already promised, what to put aside for goals and yearly costs, and what is left for each day.
- **Backup:** everything you entered in one file that you keep. Restoring adds only what is missing, also in a new account.
- **Count your cash:** enter how many notes and coins you have, and the difference becomes an expense or a corrected balance.
- **Which pack is cheaper?** Compares the price of a kilogram, a litre or a piece.
- **Settle a group:** a trip, a party or a shared flat: write down who paid for what, and see who pays whom with as few payments as possible. Send the result, and save your share as one expense.
- **Search everything:** pages, people, bills, papers and every expense from one box. A page is found by what you call it too, like `petrol` or `EMI`.
- **Days without spending:** how many this month and in a row, with a goal if you like. Rent and subscriptions do not count.
- **Story of the year:** the most expensive month, what you kept and what you bought most often, as a picture to share with or without amounts.
- **Evening reminder** in the Android app, only on days without an entry.
- **Get paid by UPI:** show a QR code with your UPI ID and the amount, also for a friend who owes you or for a group. The money goes from their UPI app to yours; Spendly moves none and does not see the payment.
- **Change many entries at once:** tick them, then change the category, the trip or the account, or delete them, with undo.
- **Needs, wants and savings:** how much of the month's income went where, compared with a simple plan like 50/30/20. You decide what is a need.
- **What habits cost:** tea, cabs and other small things bought again and again, what they come to in a year, and what stays when you cut one.
- **FD and RD calculator:** what a deposit pays at the end, and what is left after tax.
- **In-hand salary:** from the yearly package in an offer letter to what reaches the bank each month.
- **No-cost EMI check and chit fund:** what they really cost or bring, as a yearly interest rate.
- **Get out of debt:** cards and loans in one plan, with what to pay first and the month in which you are free.
- **Your Home:** choose which parts it shows, and keep up to eight favourite pages one tap away.
- **Renewals and warranties:** insurance, pollution certificate, licence, warranty or fixed deposit, with a reminder before it ends.
- **Story of the month:** a few cards to swipe through when a month is over. You can share it as a picture, with or without amounts.
- **Calculators:** loan and EMI, SIP, GST, and income tax for both regimes.
- **Advisor:** tips and answers worked out from your own figures on the device.
- **Works without a connection:** what was loaded stays readable, and new entries are sent later, once.
- **PIN lock** on each device. The Android app can open it with your fingerprint or face, on Android 10 and newer.
- **20 themes:** ten colours and ten that move behind the page, shown below.
- **Languages:** 14 on every page: English, Hindi, Telugu, Tamil, Kannada, Malayalam, Marathi, Bengali, Gujarati, Punjabi, French, Spanish, German and Arabic, which reads from right to left. Spendly starts in the language of your phone. No fluent reader has checked the translations yet. Tell Spendly understands English, Hindi and Telugu, and the page about the developer is in English.

The tax page is for people under 60 who live in India and have ordinary income. It is a guide, not tax advice.

## Themes

Ten colour themes, each in light or dark, and ten 3D Live themes with stars, petals, snow, sparks or falling signs behind every page. The Live themes are always dark, and stand still if your phone is set to less motion.

![The 20 themes](screenshots/themes.webp)

## Your data

- Your entries are stored in the database under your account. Its access rules keep every other user out. The developer runs the database and could technically open it, as with most online services.
- Sorting what you write, questions, photos of bills, bank statements, bank messages, payment notifications, the forecast and the advisor run on your device.
- For an account, Spendly keeps the name, the balance and, if you enter them, the last 3 or 4 digits. It never asks for the whole number.
- Speech is written down by your phone or browser, which may send the sound to its maker.
- A backup file is not encrypted: anyone who has it can read it. Settings and the photo are not in it.
- A new account works only after the code from the email was entered, so nobody can use an address that is not theirs.
- Signing in with Google is there too, once it is switched on in Supabase. Google sends name, email and the address of the picture; Spendly never sees the Google password.
- You can delete all entries or your whole account in Settings. The website's [privacy page](https://spendly-ai.vercel.app/privacy) says what is kept where.
- The PIN keeps others out of the open app. It does not encrypt what is stored on the device.

## Not ready yet

- Codes for new accounts and forgotten passwords need an email sender in the Supabase settings. Until it is set up for the website, new accounts there are not asked for a code, and "Continue with Google" stays hidden.
- Signing in with Google was tested with a stand-in for Google, not yet with a real Google account.
- No fluent reader has checked the 13 translations, and no real bank messages, bank statements or photos of bills were used for testing.
- It was tested in Chrome, on virtual Android phones and on one real phone, not yet in Safari. Reading payment notifications was not yet tried with real payments, and opening the lock with a fingerprint not yet on a real phone.

## How it is built

| Part | With |
| --- | --- |
| Interface | React, Vite, GSAP, Lenis, Three.js |
| Sign-in and database | Supabase (Postgres with row-level security) |
| Tell Spendly | Rules for amounts and days, and an own small model for the category (plain JavaScript, 258 KB to download) |
| Scan a bill | [PP-OCRv6 tiny](https://github.com/PaddlePaddle/PaddleOCR) by PaddlePaddle (Apache-2.0) run by [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) (MIT), and own rules for amount, date and shop. The website loads about 10 MB when the first bill is scanned, and keeps it; the Android app has it inside |
| Bank statements | [PDF.js](https://github.com/mozilla/pdf.js) by Mozilla (Apache-2.0), loaded when a PDF is chosen, and own rules for the columns |
| Android | Capacitor |

Amounts are added up in whole paise and days are kept as plain dates, so no sum depends on rounding or on the time zone.

```
api/        the health check, and the newest Android version
dev/        a local stand-in for Supabase, made-up data, and the browser checks
src/ai/     reads what you write and finds the category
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

To use your own Supabase project, run the files in `supabase/migrations` in its SQL editor, in the order of their names, and put the address and the public key in `.env` (see `.env.example`). Under Authentication, switch on "Confirm email", add your own SMTP sender, and paste the two emails from `supabase/templates`: they carry the code.

For "Continue with Google", do that email part first. Then:

1. In the [Google Cloud Console](https://console.cloud.google.com/), set up the OAuth consent screen for an External app and publish it.
2. Create an OAuth client ID of the type Web application, with `https://<your project>.supabase.co/auth/v1/callback` as the authorized redirect URI.
3. In Supabase, under Authentication, Sign In / Providers, switch on Google and paste the client ID and the secret. They belong only there, never in this repository.
4. Under URL Configuration, add `https://<your website>/**` and, for the Android app, `io.github.pranaykumar02.spendly://login` to the redirect URLs.

The button shows by itself when both are on. It stays hidden while new emails are not checked, because Google opens an older account with the same email.

## Checks

```
npm run lint
npm test              # sums, dates, tax, database rules, offline queue, advice
npm run check:use     # uses the site in Chrome like a person: 72 tasks from start to end
npm run check:languages  # every page and form in 13 languages on a very small phone
npm run check:pages   # opens every page in four sizes and looks for errors and hard to read text
```

The last three need Chrome. All of them use made-up data and a local database.

## How good is Tell Spendly?

| Test sentences | Amount and day | Category |
| --- | --- | --- |
| First set, 170 sentences, first run | 100% | 98.4% |
| Hard set, 132 long and badly spelled sentences, first run | 97.0% | 97.8% |
| Words the model has never seen | | 77% |

The developer wrote both sets by hand, separate from the training words, so real use will score lower. The faults found in amounts and days were fixed afterwards. When the model is less than 65% sure, the app asks; in these two sets that covered every wrong category. Amounts never come from the model.

### Bank messages

Measured on 50 new messages, each scored once before anything was fixed for it: 30 of 36 payments were read, 2 were offered with a wrong amount, and 13 of 14 codes, failed payments, reminders and offers gave no entry. So expect about 8 in 10 to be read. The faults found were fixed and the messages are now tests, together with two older sets.

The developer made the messages up after the wording Indian banks commonly use; no real one was used. Every bank words them differently. A shared message is never saved before you have checked it, and when a message has several amounts, the app asks you to check the one it took.

### Payment notifications

Measured once on 50 new made-up notifications: 29 of 30 payments were read, none with a wrong amount, and 19 of 20 others (codes, offers, requests, failed payments) were left alone. 14 were added without asking, all with the right amount and direction. The same person made up the notifications and wrote the rules, so real ones will score lower. `node dev/ai/score-notices.js` shows the numbers after the fixes.

- One payment told by the bank and by Google Pay becomes one entry.
- Card bills and transfers to an own account are not ticked, because the purchases were counted already.
- Codes and chats are never kept.
- Since Android 15 the phone hides a notification with a one-time code in it from other apps, [as Android's documentation says](https://developer.android.com/about/versions/15/behavior-changes-all). A payment message in the same notification can then be missed. The app says so in its settings.

### Questions

Three sets of questions the rules had not seen, each scored once before anything was fixed for it: 46 of 46 ordinary ones were right, but only 22 of 43 and 29 of 45 with messy wording. The faults found were fixed and all are now tests, together with the first set. So expect ordinary questions to work and unusual ones to fail at times; then Spendly says that it did not understand. None of 497 ordinary entries is taken for a question. `node dev/ai/score-questions.js` shows the numbers.

### Bills

Measured once on 63 made-up bills of seven kinds that the rules had not seen, drawn as clean scans, ordinary photos and bad photos (tilted, dark, blurred):

| | Amount | Date | Shop |
| --- | --- | --- | --- |
| Clean scan, 21 | 21 | 19 | 18 |
| Ordinary photo, 21 | 21 | 21 | 18 |
| Bad photo, 21 | 19 | 16 | 16 |

Both wrong amounts came with the note to compare them with the bill. The faults found were fixed afterwards. The pictures were drawn by a program, so photos of real, crumpled or faded bills will score lower. `node dev/ai/score-receipts.js 21 --test` runs it.

### Bank statements

Measured on 32 made-up PDF statements in layouts the rules had not seen, with 1,317 payments. In the first run 20 of 32 were read whole, and 857 of the 1,317 payments. No payment was made up, and none was wrong without a note. The faults found were fixed, and now all 32 are read whole, but these layouts are no longer new to the rules. So expect about 6 in 10 new layouts to be read whole. The files were printed by a program; real statements will score lower. `node dev/ai/score-statements.js 32 --test` runs it.

```
npm run ai:train      # makes src/ai/model.json from dev/ai/words.txt in a few seconds
npm run ai:score      # the scores for each language
```

## How good is the forecast?

Measured on 400 simulated people, not on real ones: on day 8, 15 and 22 of a month it misses the month's total by 11%, 9% and 6% on average. Taking last month's total instead misses by 17%. The real total ends inside the shown range in 78% to 85% of the months. `node dev/forecast-score.js 400 5000` shows these numbers.

The warning that the budget runs out was measured on 200 other simulated people, once, with budgets between 75% and 125% of what they really spent: about 8 in 10 warnings were right, and most of the others ended within 5% of the budget. It saw about two thirds of the months that went over. Run it with `node dev/warning-score.js`.

## Android

`npm run app:sync` puts the site into the Android project (this step needs Node 24). The app runs on Android 8 and newer. The **Android app** workflow on GitHub builds the APK. Every build is opened on two virtual phones.

### Two editions

- **standard** is for everybody.
- **notices** can also read payment notifications. In India, Google Play Protect may refuse to install such an app from a browser or a chat, [as Google explains](https://developers.google.com/android/play-protect/warning-dev-guidance). It is only built for trying out and is not part of a release.

### Publish a version

1. Once only: `powershell -ExecutionPolicy Bypass -File dev\make-key.ps1` makes the signing key and stores it as the secrets `ANDROID_KEYSTORE_BASE64` and `ANDROID_KEYSTORE_PASSWORD`. The key must never be in the repository. Keep two copies: without it, nobody can update the app they have installed.
2. Raise `version` in `package.json` and describe the version in `CHANGELOG.md`.
3. When that is on `main`, push a tag with the same number, such as `v2.0.0`. GitHub builds and signs the app, opens it on the virtual phones and prepares a draft release.
4. Read the draft on GitHub and publish it. The website then offers the download, and installed apps say that a new version is ready.

Without the key, the workflow signs with one that is thrown away. Such a build is for trying out only.

## Credits

Made by [Pranay Kumar Vonamala](https://github.com/Pranay-Kumar-02). The light on the 3D card is the HDRI "Studio Small 09" from [Poly Haven](https://polyhaven.com) (CC0). The typeface is Anek by Ek Type (OFL).
