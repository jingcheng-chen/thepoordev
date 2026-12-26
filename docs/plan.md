# Plan: next features

Written 2026-12-26 against `main` at `748f0cd` (143 offers, 6 categories). Each numbered step is one pull request. Start its title with the step, such as "Plan 3: email offers", so the merged PRs show what is done.

## Order

| Step | What | Needs | Can run alongside |
|---|---|---|---|
| 1 | Record price changes in the data | – | – |
| 2 | Set up email, storage and auth; make the menu fit | 1 | 8 |
| 3 | Email offers | 2 | 4, 5, 6, 7, 8 |
| 4 | Object storage offers | 2 | 3, 5, 6, 7, 8 |
| 5 | Auth offers | 2 | 3, 4, 6, 7, 8 |
| 6 | Fill gaps in hosting and database offers | 2 | 3, 4, 5, 7, 8 |
| 7 | Free stack pages, with the first two stacks | 2 | 3, 4, 5, 6, 8 |
| 8 | "What changed" page and RSS | 1 | 2 to 7 |
| 9 | The other stacks | 3 to 7 | 10 |
| 10 | Head-to-head pages | 6 | 9 |
| Weekly | Price re-check (a scheduled task, not a PR) | 1, decision A | everything |
| 11 | Later: CI minutes and monitoring | 9 | 12 |
| 12 | Later: student and startup credits | 9, decision B | 11 |

Steps 1 and 2 go first because they change the shared files (`schema.ts`, `categories.ts`). After that, the offer steps only touch their own folder in `data/`.

## Decisions for Chen

- **A. Who merges?** Recommended: Claude merges PRs that only change files in `data/` once checks pass, including the weekly re-check. Chen approves site changes and community PRs. Until this is decided, Chen merges everything.
- **B. Do student and startup credits belong here?** Today's rule is that "an ordinary developer can sign up". Recommended: list student offers and startup programs with open applications, on their own page, and leave out those that need an investor or a referral. Not needed until step 12.

## Every step is done when

- `npm run check` and `npm run build` pass, and new pages work on a phone and without JavaScript.
- New fields are explained in `data/README.md`.
- Every number comes from an official page read that day, following [CONTRIBUTING.md](../CONTRIBUTING.md).

## Steps

### 1. Record price changes in the data

Git shows that a number changed, but not whether the provider changed it or we fixed a mistake. So the offer file says it. Add two optional fields for every category:

```yaml
history:
  - date: 2027-01-10
    kind: price-up      # price-up, price-down, limits-cut, limits-raised, ended or correction
    before: $5 a month
    after: $7 a month
ended: 2027-01-10       # the offer is gone; keep the file instead of deleting it
```

- Leave ended offers out of listings, counts, `npm run stale` and `npm run links`.
- Add `npm run changes -- <base>`: it fails when `price`, `free_tier` or `specs` differ from the base commit and there is no new `history` entry. Filling in a field that was missing is allowed. Run it on pull requests in `check.yml`; the `links` job already fetches full git history.

**Done when** a test PR that changes a price fails without an entry and passes with one, and an offer with `ended` disappears from its category page.

### 2. Set up email, storage and auth; make the menu fit

Add all three categories in one PR: `schema.ts`, `categories.ts`, `content.config.ts`, `data/README.md` and the issue form. The home page lists them under "Being collected now" until they have enough offers, so this is safe to merge before the data exists.

| Folder | Main specs | Sorted by |
|---|---|---|
| `email` | emails per month and per day, price per extra 1,000, sending domains, log retention | monthly price, then most emails |
| `storage` | price per GB stored and downloaded, free GB of each, monthly minimum, S3-compatible | cost of storing 100 GB and downloading 100 GB a month |
| `auth` | monthly active users included, price per extra user, social login, passkeys, enterprise SSO, own domain | monthly price, then most users |

- Most of these offers are free and would tie at $0, and ties are alphabetical today. Add the second sort key from the table.
- Add an optional `upgrade` field for the next paid plan (`name`, `amount`, `currency`, `period`). Steps 6, 7 and 10 use it to show where paying starts.
- The menu already has seven links. Group the categories so that nine, plus stacks, changes and comparisons, fit on a phone.

**Done when** the three categories show as "Being collected now", and one sample file for each validates (not committed).

### 3, 4, 5. Offers for the new categories

Aim for at least 10 offers from 8 providers in each. These are candidates to check, not confirmed offers:

- **Email:** Resend, Brevo, Mailgun, Postmark, Amazon SES, Mailtrap, SMTP2GO, MailerSend.
- **Storage:** Cloudflare R2, Backblaze B2, Tigris, Amazon S3, Supabase Storage, Wasabi, Hetzner, Scaleway, Storj.
- **Auth:** Clerk, Auth0, Supabase Auth, Firebase Auth, WorkOS, Kinde, Stytch, Amazon Cognito, Descope.

**Done when** the category page is live with at least 10 offers, each with `catches` and, for free plans, `upgrade` where a next plan exists.

### 6. Fill gaps in hosting and database offers

A "$0 SaaS" is only honest if the free plan allows commercial use, and 17 of 19 hosting offers do not say. Check `commercial_use`, `card_required` and `upgrade` for every hosting and database offer. Add `commercial_use` to the database, email, storage and auth formats only if a provider's terms turn out to restrict it.

**Done when** every hosting offer has `commercial_use`, or the PR lists the official pages that were checked without an answer.

### 7. Free stack pages, with the first two stacks

One file per stack in `data/stacks/`, shown at `/stacks/` and `/stacks/<name>/`:

```yaml
title: Run a side project for under €5 a month
for: One small web app with a database and its own domain
budget: { amount: 5, currency: EUR }
parts:
  - offer: hosting/cloudflare-workers-paid
    why: One sentence on why this one.
    first_limit: What you run into first, and what happens then.
    estimate: 5             # monthly cost; required if the offer is usage-based
    assumes: Under 10 million requests a month
```

- Prices, catches and check dates come from the offers, so they are never typed twice. Each page shows the monthly total, what is due on day one, and each part's `upgrade` price.
- The code counts pay-as-you-go offers as $0 (`usdPerMonth`), which is why `estimate` is required for them.
- A stack called "$0" uses the provider's free subdomain and shows the price of a domain separately.
- `validate.ts` rejects unknown folders in `data/`, so teach it about stacks. It should fail if a part does not exist, is sold out or has ended, if a commercial stack uses a non-commercial plan, or if the total is over budget.
- Start with two stacks that need only today's categories: a static site for $0, and a side project under €5.

**Done when** both pages are live and linked from the home page, and breaking any of those rules fails validation.

### 8. "What changed" page and RSS

Build `/changes/` and `/changes/rss.xml` from `history`, newest first, leaving out corrections. Show the same entries in each offer's details. History starts now, so link the page from the menu only once it has 5 entries.

**Done when** a sample entry shows on the page, in the offer and in a valid feed, and a correction shows in none of them.

### 9. The other stacks

Add "Run a SaaS for $0" (hosting, database, auth, email and storage), an AI app on a small budget, and everything on one cheap VPS.

**Done when** the three stacks pass validation and each has been checked for parts that do not work together.

### 10. Head-to-head pages

List chosen pairs in `data/comparisons.yaml`, each with a one-sentence verdict written by hand, shown at `/compare/<a>-vs-<b>/`. The table, catches, upgrade price and history come from the offers. Do not generate every pair: the 18 database offers alone would make 153 near-identical pages, which hurts search ranking.

Start with about 12 pairs people search for, such as Neon and Supabase, Vercel and Netlify, Cloudflare Pages and GitHub Pages, Turso and Cloudflare D1, and Claude Pro and ChatGPT Plus.

**Done when** each pair has one address (names in alphabetical order), both offers link to it, and validation fails if a pair spans two categories or an offer has ended.

### Weekly: price re-check

A scheduled Claude task every Monday, after `freshness.yml` updates its issue:

1. Re-check the 15 oldest offers (`npm run stale 0`), anything in the freshness issue, and AI prices older than 30 days, since those change fastest. Fifteen a week keeps about 190 offers inside the 90-day limit; raise it as the list grows.
2. Refresh `data/fx.yaml` when it is over 30 days old.
3. Open one PR with new `verified` dates and `history` entries. If a page cannot be read, leave its date alone and say so.
4. Review community PRs against their sources and report to Chen.

**Done when** the first run has produced a PR that passes the checks.

### 11 and 12. Later

- **11. CI minutes and monitoring:** two categories, added the same way as steps 2 to 5.
- **12. Student and startup credits:** one category with who is eligible, how much, and when it expires.

## Not planned

User accounts, reviews and comments: they bring spam and moderation work.
