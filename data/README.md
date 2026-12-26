# Data format

One YAML file per offer: `data/<category>/<provider>-<plan>.yaml`. The folder is the category and the file name is the id.

Categories: `vps`, `ai-api`, `ai-subscriptions`, `hosting`, `databases`, `domains`.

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
card_required: false           # optional: leave out if you could not confirm it
availability: sold-out         # optional: limited or sold-out; leave out when anyone can order it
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

**Leave out what you cannot confirm.** A missing optional field shows as "unknown"; a guess is worse.

## When something changes

Any change to `price`, `free_tier` or `specs` needs a new `history` entry, so readers can see what the provider did. Use `kind: correction` when the provider changed nothing and our file was wrong, and `kind: changed` when it is neither clearly better nor worse. Filling in a field that was missing needs no entry, except `price.renewal` and `price.commitment_months`, because leaving those out means there is nothing to declare.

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
# domains: one file per registrar and TLD, such as example-dev.yaml.
# Use price.period: year. price.renewal is required, even when it equals year one.
specs:
  tld: .dev
  transfer: 12                 # optional
  whois_privacy: free          # optional: free, extra or none
```

## Rules

- No affiliate, referral or tracking links.
- Sources must be official provider pages, not reviews or comparison sites.
- `verified` changes only when you re-checked every number in the file.

The data is licensed [CC BY 4.0](LICENSE).
