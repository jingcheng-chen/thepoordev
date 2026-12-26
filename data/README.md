# Data format

One YAML file per offer: `data/<category>/<provider>-<plan>.yaml`. The folder is the category and the file name is the id.

Categories: `vps`, `ai-api`, `ai-subscriptions`, `hosting`, `databases`, `storage`, `auth`, `email`, `ci`, `monitoring`, `credits`, `domains`.

Run `npm run validate` to check your files. The exact rules live in [`src/lib/schema.ts`](../src/lib/schema.ts).

## Fields every offer has

```yaml
name: Free plan                # plan name, without the provider
provider: Example Cloud
url: https://example.com/pricing
summary: One neutral sentence on what it is good for.
price:
  amount: 0                    # what you pay in the first period; leave out only for period: usage
  currency: USD                # USD, EUR or GBP, as listed by the provider
  period: month                # month, year, once or usage (pay-as-you-go)
  renewal: 5                   # optional: price after the first period, when it differs
  commitment_months: 12        # optional: months paid up front to get this price
  tax_included: false          # optional: is VAT or sales tax in the listed price?
free_tier:                     # optional: only when it can be used without paying
  type: forever                # forever, trial or credits
  limits: 1 project, 0.5 GB storage
upgrade:                       # optional: the cheapest paid plan above a free one
  name: Pro
  amount: 20                   # leave out only for period: usage
  currency: USD
  period: month
card_required: false           # optional: true only when a card is needed; false when the provider documents another way to pay, such as PayPal or a bank transfer
availability: sold-out         # optional: limited or sold-out; leave out when anyone can order it
not_stated: [port_mbps]        # optional: fields the provider's own pages do not answer, see below
not_applicable: [traffic_tb]   # optional: fields that make no sense for this offer, see below
catches:                       # what would surprise someone later; [] if you found none
  - Sleeps after 15 minutes without traffic.
sources:                       # official pages where every number can be checked
  - https://example.com/pricing
verified: 2026-12-26           # the day you checked the numbers
history:                       # only when something changed after the offer was listed
  - date: 2027-01-10           # the day it changed or, if unknown, the day you noticed
    kind: price-up             # price-up, price-down, limits-cut, limits-raised, changed or correction
    before: $5 a month
    after: $7 a month
ended: 2027-03-01              # only when the offer is gone; keep the file instead of deleting it
specs: {}                      # depends on the category, see below
```

`price.amount` is per period as listed. If a plan costs 36 per year, write `amount: 36` and `period: year`, not 3 per month. If "3 per month" is only available when you pay 12 months up front, write `amount: 3`, `period: month`, `commitment_months: 12`.

A paid plan with a free tier is best as one file for the free plan (`amount: 0`), plus a second file for the paid plan if that is also cheap enough to list.

## Missing values

**Never guess.** Leave the field out, and say why if you know:

| Why there is no value | What to write | What the site shows |
|---|---|---|
| Nobody has looked it up yet | Leave it out | Not checked yet |
| You read the provider's pricing, docs and terms, and they do not say | Leave it out and add its name to `not_stated` | Not stated |
| The question makes no sense for this offer | Leave it out and add its name to `not_applicable` | – |

```yaml
card_required: false
not_stated: [backups]
not_applicable: [sleeps_when_idle]
specs:
  engine: sqlite
```

- Both lists take any optional field under `specs` except `model_by` and `monthly_minimum`, plus `card_required`, `tax_included` and, where it is optional, `locations`. Write the name alone, without `specs.`.
- A price for extra use, such as `extra_per_user`, is `not_applicable` when you cannot buy more on that plan.
- No limit at all is `unlimited`, and nothing included is `0` or `none` where the field allows it. Those are values, not gaps.
- When you find the value later, fill it in and take the name off the list. That needs no `history` entry.

## When something changes

Any change to `price`, `free_tier`, `upgrade` or `specs` needs a new `history` entry, so readers can see what the provider did. Use `kind: correction` when the provider changed nothing and our file was wrong, and `kind: changed` when it is neither clearly better nor worse. Filling in a field that was missing needs no entry, except `price.renewal` and `price.commitment_months`, because leaving those out means there is nothing to declare.

An offer with `ended` disappears from the site and the checks skip its links and age.

## Specs by category

```yaml
# vps (also needs `locations`)
locations:
  - { country: DE, city: Falkenstein }
specs:
  vcpu: 2
  cpu: shared                  # shared or dedicated
  arch: x86                    # x86 or arm
  ram_gb: 4
  disk_gb: 40
  disk_type: nvme              # optional: nvme, ssd or hdd
  traffic_tb: 20               # optional: outbound per month, or unlimited
  port_mbps: 1000              # optional
  ipv4: included               # included, extra or none
```

Two conventions, because few providers state them: write `cpu: shared` unless the provider says dedicated, and `arch: x86` unless it says Arm.

If the price or specs differ by region, make one file per price and list only the matching locations in each.

```yaml
# ai-api: one file per provider and model. Use price.period: usage, with no amount.
specs:
  model_id: example-small      # optional
  model_by: Example Labs       # optional: model maker, when it is not the provider
  input_per_mtok: 0.10         # per million tokens, in price.currency
  output_per_mtok: 0.40
  cached_input_per_mtok: 0.01  # optional
  context_tokens: 128000       # optional
  open_weights: true           # optional
  trains_on_data: false        # optional
```

```yaml
# ai-subscriptions
specs:
  kind: coding                 # assistant, coding or both
  usage: 300 premium requests per month
  models: [Example Large]      # optional
  trains_on_data: false        # optional
```

```yaml
# hosting (`locations` is optional)
specs:
  runs: [static, functions]    # static, node, python, docker, functions, php
  bandwidth_gb: 100            # optional: per month, or unlimited
  storage_gb: 1                # optional
  ram_mb: 512                  # optional
  sleeps_when_idle: true       # optional
  commercial_use: false        # optional
  custom_domain: true          # optional
```

```yaml
# databases (`locations` is optional)
specs:
  engine: postgres             # postgres, mysql, sqlite, mongodb, redis, kv, other
  storage_gb: 0.5              # optional
  max_databases: 10            # optional, or unlimited
  sleeps_when_idle: true       # optional
  backups: false               # optional
```

```yaml
# storage (`locations` is optional)
# Pay-as-you-go: use price.period: usage, even if some of it is free, and list the free part as included.
# If nothing is included, write 0. If a minimum charge covers some use, list that as included.
specs:
  included_gb: 10              # optional, 0 or unlimited
  included_download_gb: 100    # optional, 0 or unlimited; if it grows with what you store, write it for 100 GB
  stored_per_gb: 0.015         # per GB a month beyond that; required for usage, not_applicable if you cannot buy more
  download_per_gb: 0           # per GB beyond that; same rule
  monthly_minimum: 5           # optional: the least you are billed
  s3_compatible: true          # optional
```

Pay-as-you-go storage is compared by the cost of storing 100 GB and downloading 100 GB a month. Put request fees and minimum storage times under `catches`.

```yaml
# auth
specs:
  users_included: 10000        # optional: monthly active users, or unlimited
  extra_per_user: 0.02         # optional: not_applicable if you cannot buy more
  social_login: true           # optional
  passkeys: true               # optional
  enterprise_sso: extra        # optional: included, extra or none
  custom_domain: false         # optional: can the login page use your own domain?
```

```yaml
# email
specs:
  emails_per_month: 3000       # optional, or unlimited
  emails_per_day: 100          # optional, or unlimited
  extra_per_1000: 0.90         # optional: not_applicable if you cannot buy more
  sending_domains: 1           # optional, or unlimited
  log_days: 30                 # optional
```

For auth, email and CI, an ongoing free allowance is a free plan: write `amount: 0`, `period: month` and the price for extra use. Use `period: usage` only when you pay from the first user, email or minute.

```yaml
# ci
specs:
  machine: 2 vCPU Linux        # what the minutes and the rate below are for
  minutes_per_month: 2000      # optional, or unlimited; convert credits to minutes on that machine
  extra_per_minute: 0.006      # optional: not_applicable if you cannot buy more on this plan
  os: [linux, windows, macos]  # what you can build on with this plan
  concurrent_jobs: 20          # optional, or unlimited
```

```yaml
# monitoring: leave out the fields for what it does not watch, without listing them
specs:
  watches: [uptime, cron]      # uptime, cron, errors, logs, metrics
  monitors: 50                 # optional, or unlimited: uptime and cron monitors
  interval_minutes: 5          # optional: shortest time between two uptime checks
  errors_per_month: 5000       # optional, or unlimited
  logs_gb: 5                   # optional: per month, or unlimited
  retention_days: 30           # optional
  users: 1                     # optional, or unlimited
```

```yaml
# credits: student offers and startup programs with open applications, not those that need an investor or a referral.
# Write price.amount: 0, and say what you get under free_tier.limits.
specs:
  for: startups                # students or startups
  eligibility: Under 5 years old and new to the provider
  worth: 1000                  # optional: the most you can get without an investor; not_applicable if it is not a sum of money
  months: 12                   # optional: how long it lasts; not_applicable if it does not end
  renewable: false             # optional: can you get it again while you qualify?
```

```yaml
# domains: one file per registrar and TLD, such as example-dev.yaml.
# Use price.period: year, with prices per year. price.renewal is required, even when it equals year one.
# If the shortest term is two years, as for .ai, add price.commitment_months: 24.
specs:
  tld: .dev
  transfer: 12                 # optional: all you pay to move it in, with the years the transfer adds
  first_price_years: 1         # optional: only when price.amount covers fewer years than the shortest term
  whois_privacy: free          # optional: free, partial, extra or none
```

The five-year total on the site is calculated: the first term at the registration price, then renewals at today's price. For .ai that is two years and then three, because both terms must be at least two years.

## Stacks

A stack is a set of offers that work together, in `data/stacks/<name>.yaml`. Prices, catches and dates are read from the offers.

```yaml
title: Run a side project for under €5 a month
summary: One sentence on who it suits.
commercial: false              # true: every hosting offer in it must have commercial_use: true
budget: { amount: 5, currency: EUR }  # the monthly total may not go over this
parts:                         # at least two
  - need: App
    offer: hosting/example-starter  # <category>/<file name without .yaml>
    why: One sentence on why this one.
    first_limit: What you run into first, and what happens then.
    alternatives: [hosting/other-free]  # optional: other offers that fit here too
  - need: File storage
    offer: storage/example-standard
    why: One sentence on why this one.
    first_limit: What you run into first, and what happens then.
    estimate: 0.50             # required for pay-as-you-go: monthly cost in the offer's currency
    assumes: 40 GB of files    # the use that the estimate is based on
  - need: AI model
    offer: ai-api/example-small
    why: One sentence on why this one.
    first_limit: What you run into first, and what happens then.
    mtok: { input: 10, output: 3 }  # for AI models, instead of estimate: million tokens a month
    assumes: 10,000 requests a month
    optional: true             # shows the price, but leaves it out of the total
```

Yearly prices are divided by twelve, and the renewal price counts when there is one. `npm run validate` fails when an offer in a stack does not exist, is sold out or has ended, or when the total is over budget.

## Head-to-head pages

[`comparisons.yaml`](comparisons.yaml) lists pairs of offers that people choose between, each with a verdict written by hand. Everything else on the page comes from the offers. Add a pair only if people really weigh the two against each other.

## Rules

- No affiliate, referral or tracking links.
- Sources must be official provider pages, not reviews or comparison sites.
- `verified` changes only when you re-checked every number in the file.

The data is licensed [CC BY 4.0](LICENSE).
