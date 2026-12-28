# TagMi investor site

Landing page, investor accounts, Flutterwave payments and automatic share certificates.

- `src/`: React front end (Vite). Landing sections are in `src/components/landing/`, pages in `src/pages/`
- `server/`: Express API with a PostgreSQL database
- `api/index.js`: the same API as a Vercel function
- `server/certificate/template.js`: the certificate artwork
- `shared/offering.js`: unit price, units on sale, projection and referral rate, used by both sides

Needs Node 26 (`nvm use` picks it up from `.nvmrc`). Development and the tests use an embedded PostgreSQL (PGlite), so no database server is needed.

## Run it

Try the whole flow without a Flutterwave account, using a fake checkout page:

```bash
npm install
npm run dev:demo
```

With Flutterwave test keys, copy `.env.example` to `.env`, fill in the Flutterwave values and run `npm run dev`.

`npm test` runs the automated tests.

## Go live on Vercel

1. Create the tables once: put the database's `DATABASE_URL` in `.env` (or the environment) and run `npm run db:migrate`.
   Run it again after any update that adds tables. It never deletes data.
2. In Vercel, set every value from `.env.example` for each environment (Preview for UAT, Production for live).
   `DATABASE_URL` and `CRON_SECRET` are required there, and the server refuses to start if a required value is missing.
3. In Flutterwave, set the webhook URL to `https://YOUR-DOMAIN/api/webhooks/flutterwave` and the secret hash to `FLW_WEBHOOK_HASH`.
4. Deploy. `vercel.json` serves the site from `dist/`, runs `/api` as one function in San Francisco (next to the
   DigitalOcean database) and checks unconfirmed payments once a day. On a Vercel Pro plan, change the cron schedule
   in `vercel.json` to `*/5 * * * *`; the Hobby plan only allows daily jobs.
5. Open `/api/offering` on the site. If a setting is missing or invalid it answers 503 and `reason` names it; for
   "startup failed", see the project's logs on Vercel.

Start live with an empty database, because test purchases use up units and certificate numbers.
Back up the database: it is the shareholder register. DigitalOcean takes daily backups of managed databases.

To run on an ordinary server instead, `npm run build` then `npm start` serves the site and API from one process.

## How a payment becomes a certificate

1. The server prices the order and holds the units for 30 minutes.
2. The investor pays on Flutterwave.
3. On the redirect, the webhook, or a check every 5 minutes, the server asks Flutterwave's API whether the payment succeeded and compares reference, currency and amount.
4. The order is marked paid and the next certificate number is issued in one database transaction, so a payment can never issue two.

If the money arrives but the shares can't be issued (underpaid, wrong currency, or sold out), the order goes to review.

```bash
npm run -s shareholders > shareholders.csv
npm run -s shareholders -- --review
```

These commands use `DATABASE_URL` from `.env`. For UAT, the connection string is in `.env.uat.local` (not in git):
`node --env-file=.env.uat.local server/register.js`.

The first command exports the register. The second lists payments that need a refund or a manual fix.

## Equity for people who didn't buy it

Admins can give units to anyone with an account, such as a marketer, at `/admin/equity`, and remove them again. The units show
on that person's dashboard. They come out of the 850,000 that are not for the public, so the units on sale don't change, and they
have no share certificate because they can be removed. Bought units can't be removed there.
Every addition and removal is kept with who did it and why:

```bash
npm run -s shareholders -- --allocations
```

## Shareholders' Agreement

Off until a version is switched on. Then buyers must enter an address, read the agreement and accept it before paying, and
each certificate comes with a personal PDF: the agreement they accepted, with their details filled in, plus a page recording
the acceptance.

The gaps to fill are read-only form fields in the PDF named `investor_name`, `investor_address`, `share_class`,
`share_count`, `amount_paid` and `accepted_on`. Any other field name is refused.

The PDF is kept in the database, not in this public repository. A version can't be changed once added, so
earlier investors keep the one they accepted. Export the final Word document as a PDF under 3 MB, then:

```bash
npm run agreement -- add final-agreement.pdf 2027-01-15
npm run agreement -- on 2027-01-15
npm run agreement -- off
npm run agreement
```

`add` stores a version without using it, `on` asks buyers to accept it, `off` stops asking, and the last lists the versions.

## Changing the unit price

The price is $5 until the end of 31 December 2026 (Lagos time), then $10. The switch is automatic.
To change it, edit `PRICES` in `shared/offering.js`, run `npm run build` and restart the server.
Unpaid orders keep the price they were created at until they expire after 72 hours.

## Referral programme

Off unless `REFERRALS_ENABLED=true`. Commissions on share sales may need regulatory approval, so get that first.
While it is off, sign-ups are not linked to a referrer and nothing is earned.

Everyone who has bought units has a link like `https://YOUR-DOMAIN/?ref=CODE`. Before their first purchase, or with only equity
given by an admin, the code is hidden and can't be used to sign up. People referred before this rule still count. Anyone who signs up with it is that person's direct
referral, and each purchase they complete earns commission in the currency paid, over three levels:

| Level | Who earns | Rate |
| --- | --- | --- |
| 1 | The person who referred the buyer | 10% |
| 2 | The person who referred level 1 | 7% |
| 3 | The person who referred level 2 | 3% |

Nobody above level 3 earns. The rates are `REFERRAL_PERCENTS` in `shared/offering.js`. A change applies to
purchases completed from then on; commissions already recorded keep their amounts.

Each person picks a username when they sign up, or later on the referrals page, and it becomes their referral code. It can't be
changed afterwards. Codes shared before that keep working.

Commissions add to a balance, kept separately for each currency. The balance can buy units, which earns nobody a
commission, or be withdrawn to a bank account. A withdrawal needs Google Authenticator turned on.

The site does not send the money. Admins pay each request by bank transfer, then mark it paid or reject it at `/admin`.
Make someone an admin once they have an account. They must also turn on Google Authenticator:

```bash
npm run -s admin -- --add EMAIL
npm run -s admin -- --remove EMAIL
npm run -s admin
```

The last command lists the admins. The same work can be done without the page:

```bash
npm run -s withdrawals > withdrawals.csv
npm run -s withdrawals -- --paid ID
npm run -s withdrawals -- --reject ID "Reason shown to the investor"
```

Before paying, check that `balance_left` is not below zero, which means a purchase behind the money was refunded, and that
your bank shows the same account name. Rejecting returns the money to the balance.
The smallest withdrawal is `MIN_WITHDRAWAL_MINOR` in `shared/offering.js`.

Refunds are not detected automatically, so void the commissions when you refund a purchase. That cancels every level:

```bash
npm run -s commissions > commissions.csv
npm run -s commissions -- --void REFERENCE
```

## Google Authenticator

Investors turn it on under Security. Logging in and using referral earnings then also need a code, and turning it on
logs out their other devices. They get eight recovery codes for a lost phone. If they lose those too, confirm who they are, then:

```bash
npm run -s authenticator-off -- EMAIL
```

The keys are stored in the database as they are, so treat a copy of the database as secret.
