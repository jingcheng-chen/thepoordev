/**
 * The data format. One YAML file per offer in data/<category>/<slug>.yaml.
 * Used by the site build and by `npm run validate`, so there is one source of truth.
 * Every object is strict: a misspelled field is an error, not a silent omission.
 */
import { z } from 'astro/zod';

export const CATEGORIES = ['vps', 'ai-api', 'ai-subscriptions', 'hosting', 'databases', 'storage', 'auth', 'email', 'ci', 'monitoring', 'credits', 'domains'] as const;
export type Category = (typeof CATEGORIES)[number];

const AFFILIATE_PARAMS = /^(ref|refid|referral|referrer|aff|affid|aff_id|affiliate|affiliate_id|via|partner|irclickid|clickid|coupon|promo|utm_.+)$/i;
const AFFILIATE_PATHS = /\/(aff|affiliate|affiliates|refer|referral)(\/|\.php|$)/i;

export function isAffiliateUrl(value: string): boolean {
  const url = new URL(value);
  return [...url.searchParams.keys()].some((k) => AFFILIATE_PARAMS.test(k)) || AFFILIATE_PATHS.test(url.pathname);
}

const url = z
  .url({ protocol: /^https$/, error: 'must be a full https:// URL' })
  .refine((v) => !URL.canParse(v) || !isAffiliateUrl(v), 'looks like an affiliate, referral or tracking link; use the plain URL');

// Astro's YAML parser turns bare dates into Date objects; the validator's parser keeps strings.
const isoDate = z.preprocess(
  (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v),
  z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'must be a date like 2026-12-26')
  .refine((v) => new Date(`${v}T00:00:00Z`).toJSON()?.startsWith(v) ?? false, 'is not a real date')
  // One day of slack, for contributors in time zones ahead of UTC.
  .refine((v) => Date.parse(v) <= Date.now() + 86_400_000, 'is in the future'),
);

const amount = z.number().nonnegative();
const positive = z.number().positive();
const limit = z.union([positive, z.literal('unlimited')]);
const allowance = z.union([amount, z.literal('unlimited')]);
const text = z.string().trim().min(1);

const location = z.strictObject({
  country: z.string().regex(/^[A-Z]{2}$/, 'must be a two-letter ISO country code, such as DE'),
  city: text.optional(),
});

const price = z.strictObject({
  /** What you pay in the first period, as listed. 0 for free. Omit only when period is "usage". */
  amount: amount.optional(),
  currency: z.enum(['USD', 'EUR', 'GBP']),
  /** "usage" means pay-as-you-go: put the rates in specs. */
  period: z.enum(['month', 'year', 'once', 'usage']),
  /** What it costs after the first period, when that differs. */
  renewal: amount.optional(),
  /** Months you must pay up front to get this price. 1 means true month-to-month. */
  commitment_months: z.number().int().positive().optional(),
  /** Does the listed price already include VAT or sales tax? */
  tax_included: z.boolean().optional(),
});

/** Is there a way to use this without paying? */
const freeTier = z.strictObject({
  /** forever = ongoing free plan; trial = ends after a time; credits = one-off credit. */
  type: z.enum(['forever', 'trial', 'credits']),
  /** The limits that matter, in one line. */
  limits: text.max(300),
});

/** One change after the offer was first listed. An offer that is gone uses `ended` instead. */
const change = z.strictObject({
  /** The day it changed or, if the provider does not say, the day we noticed. */
  date: isoDate,
  /** changed = neither clearly better nor worse; correction = our file was wrong, the offer did not change. */
  kind: z.enum(['price-up', 'price-down', 'limits-cut', 'limits-raised', 'changed', 'correction']),
  before: text.max(160),
  after: text.max(160),
});

/** The cheapest paid plan above a free one: where paying starts. */
const upgrade = z
  .strictObject({
    name: text.max(80),
    /** Leave out only when period is "usage". */
    amount: positive.optional(),
    currency: z.enum(['USD', 'EUR', 'GBP']),
    period: z.enum(['month', 'year', 'once', 'usage']),
  })
  .refine((u) => u.period === 'usage' || u.amount !== undefined, { path: ['amount'], message: 'is required unless period is "usage"' });

const base = {
  /** Plan or product name, without the provider name. */
  name: text.max(80),
  provider: text.max(60),
  /** Where a reader goes to get it. No affiliate links. */
  url,
  /** One neutral sentence on what it is good for. */
  summary: text.max(200),
  price,
  free_tier: freeTier.optional(),
  upgrade: upgrade.optional(),
  /** Needed for the free tier or to sign up. Omit if you could not confirm it. */
  card_required: z.boolean().optional(),
  /** Leave out when anyone can order it now. */
  availability: z.enum(['limited', 'sold-out']).optional(),
  /** What would surprise someone after signing up. Write at least one, or [] if you looked and found none. */
  catches: z.array(text.max(240)).max(6),
  /** Fields left out because the provider's own pages do not say. A field that is left out and not listed has not been looked up. */
  not_stated: z.array(text).min(1).optional(),
  /** Fields left out because they make no sense for this offer, such as the price of extra use when you cannot buy more. */
  not_applicable: z.array(text).min(1).optional(),
  /** Official pages where the price and specs can be checked. */
  sources: z.array(url).min(1),
  /** The day a person or agent last checked every number here against the sources. */
  verified: isoDate,
  /** What changed since the offer was listed. `npm run changes` fails when an entry is missing. */
  history: z
    .array(change)
    .min(1)
    .refine((list) => new Set(list.map((c) => `${c.date} ${c.kind}`)).size === list.length, 'has two entries of the same kind on one day; combine them')
    .optional(),
  /** The day the offer stopped existing. It is then left out of the site, but the file stays. */
  ended: isoDate.optional(),
};

const specs = {
  vps: z.strictObject({
    vcpu: positive,
    cpu: z.enum(['shared', 'dedicated']),
    arch: z.enum(['x86', 'arm']),
    ram_gb: positive,
    disk_gb: positive,
    disk_type: z.enum(['nvme', 'ssd', 'hdd']).optional(),
    /** Included outbound traffic per month, in TB. */
    traffic_tb: limit.optional(),
    port_mbps: positive.optional(),
    /** extra = costs more than the listed price. */
    ipv4: z.enum(['included', 'extra', 'none']),
  }),
  'ai-api': z.strictObject({
    /** Exact model id sent to the API, where there is one. */
    model_id: text.optional(),
    /** Who made the model, when it is not the provider. */
    model_by: text.optional(),
    /** Prices are per million tokens, in price.currency. */
    input_per_mtok: amount,
    output_per_mtok: amount,
    cached_input_per_mtok: amount.optional(),
    context_tokens: z.number().int().positive().optional(),
    open_weights: z.boolean().optional(),
    /** Can the provider train on what you send, on this tier? */
    trains_on_data: z.boolean().optional(),
  }),
  'ai-subscriptions': z.strictObject({
    kind: z.enum(['assistant', 'coding', 'both']),
    /** Usage allowance as the provider states it. */
    usage: text.max(200),
    models: z.array(text).optional(),
    trains_on_data: z.boolean().optional(),
  }),
  hosting: z.strictObject({
    /** What it can run. */
    runs: z.array(z.enum(['static', 'node', 'python', 'docker', 'functions', 'php'])).min(1),
    bandwidth_gb: limit.optional(),
    storage_gb: positive.optional(),
    ram_mb: positive.optional(),
    sleeps_when_idle: z.boolean().optional(),
    commercial_use: z.boolean().optional(),
    custom_domain: z.boolean().optional(),
  }),
  databases: z.strictObject({
    engine: z.enum(['postgres', 'mysql', 'sqlite', 'mongodb', 'redis', 'kv', 'other']),
    storage_gb: positive.optional(),
    max_databases: limit.optional(),
    sleeps_when_idle: z.boolean().optional(),
    backups: z.boolean().optional(),
  }),
  /** Object storage. Prices are per GB, in price.currency. */
  storage: z.strictObject({
    /** Covered by the price, or by the free allowance of a pay-as-you-go offer. 0 when nothing is. */
    included_gb: allowance.optional(),
    included_download_gb: allowance.optional(),
    /** Beyond what is included, per month. Not applicable when you cannot buy more. */
    stored_per_gb: amount.optional(),
    download_per_gb: amount.optional(),
    /** The least a pay-as-you-go account is billed per month. */
    monthly_minimum: positive.optional(),
    s3_compatible: z.boolean().optional(),
  }),
  auth: z.strictObject({
    /** Monthly active users covered by the price. */
    users_included: limit.optional(),
    /** Per extra monthly active user, in price.currency. Not applicable when you cannot buy more. */
    extra_per_user: positive.optional(),
    social_login: z.boolean().optional(),
    passkeys: z.boolean().optional(),
    /** Enterprise single sign-on (SAML or OIDC). extra = costs more than the listed price. */
    enterprise_sso: z.enum(['included', 'extra', 'none']).optional(),
    /** Can the login page run on your own domain on this plan? */
    custom_domain: z.boolean().optional(),
  }),
  /** Transactional email. */
  email: z.strictObject({
    emails_per_month: limit.optional(),
    emails_per_day: limit.optional(),
    /** Per 1,000 emails beyond what is included, in price.currency. Not applicable when you cannot buy more. */
    extra_per_1000: positive.optional(),
    sending_domains: limit.optional(),
    log_days: positive.optional(),
  }),
  /** Hosted build machines. */
  ci: z.strictObject({
    /** The machine that the minutes and the rate below are for, such as "2 vCPU Linux". */
    machine: text.max(40),
    minutes_per_month: limit.optional(),
    /** Beyond what is included, in price.currency. Not applicable when you cannot buy more on this plan. */
    extra_per_minute: positive.optional(),
    /** Systems you can build on with this plan, even if they use up the minutes faster. */
    os: z.array(z.enum(['linux', 'windows', 'macos'])).min(1),
    concurrent_jobs: limit.optional(),
  }),
  monitoring: z.strictObject({
    watches: z.array(z.enum(['uptime', 'cron', 'errors', 'logs', 'metrics'])).min(1),
    /** Uptime and cron monitors together, when they share one limit. */
    monitors: limit.optional(),
    /** The shortest time between two uptime checks. */
    interval_minutes: positive.optional(),
    errors_per_month: limit.optional(),
    logs_gb: limit.optional(),
    retention_days: positive.optional(),
    users: limit.optional(),
  }),
  /** Student offers and startup programs. price.amount is 0, and free_tier.limits says what you get. */
  credits: z.strictObject({
    for: z.enum(['students', 'startups']),
    /** Who can get it, in one line. */
    eligibility: text.max(200),
    /** The most you can get without an investor, in price.currency. Not applicable when it is not a sum of money. */
    worth: positive.optional(),
    /** How long the credit or the free plan lasts. Not applicable when it does not end. */
    months: positive.optional(),
    /** Can you get it again while you still qualify? */
    renewable: z.boolean().optional(),
  }),
  /** One file per registrar and TLD. Prices are per year: price.amount to register and price.renewal afterwards. price.commitment_months is the shortest term. */
  domains: z.strictObject({
    tld: z.string().regex(/^\.[a-z0-9.-]+$/, 'must start with a dot, such as .dev'),
    /** All you pay to move a domain in, with the years that the transfer adds. */
    transfer: amount.optional(),
    /** Years that price.amount covers, when that is less than the shortest term. The rest costs price.renewal. */
    first_price_years: z.number().int().positive().optional(),
    /** partial = hides some of the owner's details. */
    whois_privacy: z.enum(['free', 'partial', 'extra', 'none']).optional(),
  }),
} as const;

/** Leaving these out means "nothing to declare", so they are never missing. */
const DECLARED = ['model_by', 'monthly_minimum', 'first_price_years'];
const OPTIONAL_LOCATIONS: Category[] = ['hosting', 'databases', 'storage'];

/** Fields that may be listed under not_stated or not_applicable. */
export const gapFields = (category: Category): string[] => [
  ...Object.entries(specs[category].shape).filter(([name, field]) => field.safeParse(undefined).success && !DECLARED.includes(name)).map(([name]) => name),
  'card_required',
  'tax_included',
  ...(OPTIONAL_LOCATIONS.includes(category) ? ['locations'] : []),
];

interface Common {
  price: z.infer<typeof price>;
  specs: object;
  not_stated?: string[] | undefined;
  not_applicable?: string[] | undefined;
}

/** Checks that hold in every category. */
const checked = <T extends Common>(category: Category, schema: z.ZodType<T>) =>
  schema.superRefine((offer, ctx) => {
    if (offer.price.period !== 'usage' && offer.price.amount === undefined) {
      ctx.addIssue({ code: 'custom', path: ['price', 'amount'], message: 'is required unless period is "usage"' });
    }
    const allowed = gapFields(category);
    const filled: object = { ...offer, ...offer.price, ...offer.specs };
    const seen = new Set<string>();
    for (const list of ['not_stated', 'not_applicable'] as const) {
      for (const field of offer[list] ?? []) {
        const fail = (message: string) => ctx.addIssue({ code: 'custom', path: [list], message: `${field} ${message}` });
        if (!allowed.includes(field)) fail(`cannot be listed here; use one of: ${allowed.join(', ')}`);
        else if (field in filled) fail('has a value, so remove it from the list or remove the value');
        if (seen.has(field)) fail('is listed twice');
        seen.add(field);
      }
    }
  });

/** A pay-as-you-go offer needs its rates, or it would be compared as if it were free. */
const rated = <T extends Common>(category: Category, fields: string[], schema: z.ZodType<T>) =>
  checked(category, schema).superRefine((offer, ctx) => {
    for (const field of offer.price.period === 'usage' ? fields : []) {
      if (!(field in offer.specs)) ctx.addIssue({ code: 'custom', path: ['specs', field], message: 'is required when period is "usage"' });
    }
  });

export const schemas = {
  vps: checked('vps',
    z.strictObject({ ...base, locations: z.array(location).min(1), specs: specs.vps }),
  ),
  'ai-api': checked('ai-api', z.strictObject({ ...base, specs: specs['ai-api'] })),
  'ai-subscriptions': checked('ai-subscriptions', z.strictObject({ ...base, specs: specs['ai-subscriptions'] })),
  hosting: checked('hosting',
    z.strictObject({ ...base, locations: z.array(location).optional(), specs: specs.hosting }),
  ),
  databases: checked('databases',
    z.strictObject({ ...base, locations: z.array(location).optional(), specs: specs.databases }),
  ),
  storage: rated('storage', ['stored_per_gb', 'download_per_gb'], z.strictObject({ ...base, locations: z.array(location).optional(), specs: specs.storage })),
  auth: rated('auth', ['extra_per_user'], z.strictObject({ ...base, specs: specs.auth })),
  email: rated('email', ['extra_per_1000'], z.strictObject({ ...base, specs: specs.email })),
  ci: rated('ci', ['extra_per_minute'], z.strictObject({ ...base, specs: specs.ci })),
  monitoring: checked('monitoring', z.strictObject({ ...base, specs: specs.monitoring })),
  credits: checked('credits',
    z
      .strictObject({ ...base, specs: specs.credits })
      .refine((o) => o.price.amount === 0, { path: ['price', 'amount'], message: 'must be 0 for credits' })
      .refine((o) => o.free_tier !== undefined, { path: ['free_tier'], message: 'is required for credits: say what you get' }),
  ),
  domains: checked('domains',
    z
      .strictObject({ ...base, specs: specs.domains })
      .refine((o) => o.price.renewal !== undefined, { path: ['price', 'renewal'], message: 'is required for domains, even when it equals the first year' })
      .refine((o) => o.price.period === 'year', { path: ['price', 'period'], message: 'must be year for domains' })
      .refine((o) => (o.price.commitment_months ?? 12) % 12 === 0, { path: ['price', 'commitment_months'], message: 'must be whole years for domains' }),
  ),
};

const offerRef = z.string().regex(/^[a-z-]+\/[a-z0-9-]+$/, 'must be <category>/<file name without .yaml>, such as hosting/vercel-hobby');

/** A set of offers that work together, in data/stacks/. Prices, catches and dates come from the offers. */
export const stackSchema = z.strictObject({
  title: text.max(80),
  /** Who it suits, in one sentence. */
  summary: text.max(200),
  /** May the reader earn money with it? Then every hosting part must allow commercial use. */
  commercial: z.boolean(),
  /** The monthly total may not go over this. */
  budget: z.strictObject({ amount, currency: z.enum(['USD', 'EUR', 'GBP']) }),
  parts: z
    .array(
      z
        .strictObject({
          /** What this part does, such as Database. */
          need: text.max(40),
          offer: offerRef,
          why: text.max(240),
          /** What you run into first, and what happens then. */
          first_limit: text.max(240),
          /** Monthly cost in the offer's currency, when it is not simply the listed price. */
          estimate: amount.optional(),
          /** For AI models instead of estimate: million tokens a month, priced at the model's own rates. */
          mtok: z.strictObject({ input: amount, output: amount }).optional(),
          /** The use that the estimate or the tokens are based on. */
          assumes: text.max(160).optional(),
          /** Shown with its price, but not counted in the total. */
          optional: z.boolean().optional(),
          /** Other offers that fit here too. */
          alternatives: z.array(offerRef).min(1).max(4).optional(),
        })
        .refine((p) => p.estimate === undefined || p.mtok === undefined, { path: ['mtok'], message: 'cannot be combined with estimate' })
        .refine((p) => (p.estimate ?? p.mtok) === undefined === (p.assumes === undefined), { path: ['assumes'], message: 'goes together with estimate or mtok' }),
    )
    .min(2),
});
export type Stack = z.infer<typeof stackSchema>;

/** data/comparisons.yaml: pairs of offers with a page of their own. */
const side = z.strictObject({ name: text.max(40), offer: offerRef });
const comparison = z.strictObject({ a: side, b: side, verdict: text.max(240) });
export const comparisonsSchema = z.array(comparison);
export type Comparison = z.infer<typeof comparison>;

export type Change = z.infer<typeof change>;
export type Offer<C extends Category = Category> = z.infer<(typeof schemas)[C]>;
