/** How each category is titled, compared and filtered. Adding a facet value here or in data/ creates its page. */
import { getCollection } from 'astro:content';
import { COUNTRIES } from './countries';
import { domainCost, domainTerm, money, toUsd, upfront, usdPerMonth } from './money';
import { CATEGORIES, type Category, type Offer } from './schema';

export interface Facet {
  slug: string;
  label: string;
  /** Completes the heading, such as "in Germany" or "for Postgres". */
  phrase: string;
  /** Broader facets, such as continents, are listed first. */
  broad?: boolean;
}

/** The menu shows one drop-down per group, in this order. */
export const GROUPS = ['Hosting', 'Backend', 'AI', 'Tools', 'Credits'] as const;

/** What a row is sorted and filtered by. undefined = we do not know, null = it does not apply. */
export type Value = number | string | boolean | string[] | null | undefined;

export type Filter = { label: string } & (
  | { min: number[] }
  | { max: number[] }
  | { options: Record<string, string> }
  /** A checkbox. na: does an offer still match when the question does not apply to it? */
  | { is: string | boolean; na?: boolean }
);

interface Column<O> {
  /** Also the name in the address of a filtered page, so renaming one breaks shared links. */
  key: string;
  label: string;
  text: (offer: O) => string;
  value: (offer: O) => Value;
  /** The direction to sort in first. Leave out when sorting makes no sense. */
  sort?: 'asc' | 'desc' | undefined;
  filter?: Filter | undefined;
  /** details = in the offer's details, because few offers have it; none = only to sort or filter by. */
  place?: 'details' | 'none' | undefined;
}

interface Definition<C extends Category> {
  group: (typeof GROUPS)[number];
  title: string;
  /** Heading for the page; facet phrases are appended to it. */
  heading: string;
  /** Used mid-sentence: "14 VPS plans". */
  noun: [one: string, many: string];
  blurb: string;
  facetLabel: string;
  facets: (offer: Offer<C>) => Facet[];
  /** Number to sort by, in USD. */
  compare: (offer: Offer<C>) => number;
  /** Order for offers with the same price, largest first. */
  tie?: (offer: Offer<C>) => number;
  /** Says what the order is based on, when that is not simply the price. */
  sortNote?: string;
  /** What the default order is called in the sort menu, when it is not simply "Price". */
  defaultOrder?: string;
  /** The column that the Price heading sorts by, when the large price is not what the default order uses. */
  tagKey?: string;
  /** The large price and its unit. */
  headline: (offer: Offer<C>) => { price: string; unit: string };
  /** Unit price, as on a supermarket shelf label. */
  unitPrice?: { label: string; value: (offer: Offer<C>) => number };
  /** Steps for the price filter, in USD, on the same number as the order. */
  budget?: { label: string; max: number[] };
  columns: Column<Offer<C>>[];
}

const amountOf = (value: number | 'unlimited' | undefined) => (value === 'unlimited' ? Infinity : (value ?? 0));
const quantity = (value: number | 'unlimited') => (value === 'unlimited' ? 'Unlimited' : value.toLocaleString('en-US'));
const yesNo = (value: boolean) => (value ? 'Yes' : 'No');
const size = (gb: number | 'unlimited') =>
  gb === 'unlimited' ? 'Unlimited' : gb === 0 ? 'None' : gb >= 1000 ? `${gb / 1000} TB` : gb < 0.1 ? `${gb * 1000} MB` : `${gb} GB`;

export const NOT_STATED = 'Not stated';
export const NOT_APPLICABLE = '–';
export const NOT_CHECKED = 'Not checked yet';

/** What to show for a field without a value. */
export const gap = (offer: Offer, field: string) =>
  offer.not_applicable?.includes(field) ? NOT_APPLICABLE : offer.not_stated?.includes(field) ? NOT_STATED : NOT_CHECKED;

type Options = Pick<Column<never>, 'sort' | 'place'> & { filter?: Filter; /** The value is a price in the offer's currency. */ price?: boolean };

/** Builds columns from fields in specs, which know how to show a missing value. */
const columnsFor =
  <C extends Category>() =>
  <K extends keyof Offer<C>['specs'] & string>(
    key: K,
    label: string,
    format: (value: NonNullable<Offer<C>['specs'][K]>, offer: Offer<C>) => string,
    { price: isPrice, ...options }: Options = {},
  ): Column<Offer<C>> => {
    const raw = (offer: Offer<C>) => (offer.specs as Offer<C>['specs'])[key] as NonNullable<Offer<C>['specs'][K]> | undefined;
    return {
      key,
      label,
      ...options,
      text: (offer) => {
        const value = raw(offer);
        return value === undefined ? gap(offer, key) : format(value, offer);
      },
      value: (offer) => {
        const value = raw(offer) as Value;
        if (value === undefined) return offer.not_applicable?.includes(key) ? null : undefined;
        if (value === 'unlimited') return UNLIMITED;
        return isPrice ? toUsd(value as number, offer.price.currency) : value;
      },
    };
  };

/** A column that does not apply to some offers because of what they are, without listing it in each file. */
const onlyIf = <O>(applies: (offer: O) => boolean, column: Column<O>): Column<O> => ({
  ...column,
  text: (o) => (applies(o) ? column.text(o) : NOT_APPLICABLE),
  value: (o) => (applies(o) ? column.value(o) : null),
});

/** Sorts above every real number and survives JSON, unlike Infinity. */
const UNLIMITED = 1e15;
const slugify = (value: string) =>
  value.toLowerCase().normalize('NFKD').replaceAll('.', '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const WITH_ARTICLE = new Set(['AE', 'GB', 'NL', 'US']);

function locationFacets(offer: { locations?: { country: string }[] }): Facet[] {
  const facets = new Map<string, Facet>();
  for (const { country } of offer.locations ?? []) {
    const { name, slug, continent } = COUNTRIES[country]!;
    const region = slugify(continent);
    facets.set(region, {
      slug: region,
      label: continent,
      phrase: `in ${continent === 'Middle East' ? 'the ' : ''}${continent}`,
      broad: true,
    });
    facets.set(slug, { slug, label: name, phrase: `in ${WITH_ARTICLE.has(country) ? 'the ' : ''}${name}` });
  }
  return [...facets.values()];
}

const monthly = (offer: Offer) => ({
  price: offer.price.amount === 0 ? 'Free' : money(Math.round(usdPerMonth(offer) * 100) / 100),
  unit: offer.price.amount === 0 ? '' : 'a month',
});

/** What a month costs when you store 100 GB and download 100 GB. A plan that cannot grow costs its listed price. */
function storageCost(offer: Offer<'storage'>): number {
  const { specs: s, price } = offer;
  const extra = (included: number | 'unlimited' | undefined, rate = 0) => Math.max(0, 100 - amountOf(included)) * rate;
  const usage = extra(s.included_gb, s.stored_per_gb) + extra(s.included_download_gb, s.download_per_gb);
  return usdPerMonth(offer) + toUsd(Math.max(usage, s.monthly_minimum ?? 0), price.currency);
}

const RUNTIMES = {
  static: 'Static sites', node: 'Node.js', python: 'Python', docker: 'Docker', functions: 'Functions', php: 'PHP',
} as const;
const ENGINES = {
  postgres: 'Postgres', mysql: 'MySQL', sqlite: 'SQLite', mongodb: 'MongoDB', redis: 'Redis', kv: 'Key-value', other: 'Other',
} as const;
const SYSTEMS = { linux: 'Linux', windows: 'Windows', macos: 'macOS' } as const;
const WATCHES = { uptime: 'Uptime', cron: 'Cron jobs', errors: 'Errors', logs: 'Logs', metrics: 'Metrics' } as const;
const KINDS = { assistant: 'Chat assistant', coding: 'Coding', both: 'Chat and coding' } as const;

/** Domains are compared by what they cost over this many years. */
const DOMAIN_YEARS = 5;
const watches = (...kinds: Offer<'monitoring'>['specs']['watches']) => (o: Offer<'monitoring'>) => o.specs.watches.some((w) => kinds.includes(w));
const inCurrency = (value: number, offer: Offer) => money(value, offer.price.currency);
const days = (value: number) => `${value} ${value === 1 ? 'day' : 'days'}`;
const tokens = (value: number) => `${new Intl.NumberFormat('en-US', { notation: 'compact' }).format(value)} tokens`;
const MONTHLY = { label: 'Price a month', max: [0, 5, 10, 20] };

const vps = columnsFor<'vps'>();
const aiApi = columnsFor<'ai-api'>();
const aiSubscriptions = columnsFor<'ai-subscriptions'>();
const hosting = columnsFor<'hosting'>();
const databases = columnsFor<'databases'>();
const storage = columnsFor<'storage'>();
const auth = columnsFor<'auth'>();
const email = columnsFor<'email'>();
const ci = columnsFor<'ci'>();
const monitoring = columnsFor<'monitoring'>();
const credits = columnsFor<'credits'>();
const domains = columnsFor<'domains'>();

const definitions: { [C in Category]: Definition<C> } = {
  vps: {
    group: 'Hosting',
    title: 'VPS',
    heading: 'Cheapest VPS',
    noun: ['VPS plan', 'VPS plans'],
    blurb: 'Virtual servers by region, with unit prices and up-front costs.',
    facetLabel: 'Region',
    facets: locationFacets,
    compare: usdPerMonth,
    headline: monthly,
    unitPrice: { label: 'per GB of RAM', value: (o) => usdPerMonth(o) / o.specs.ram_gb },
    budget: MONTHLY,
    columns: [
      vps('ram_gb', 'RAM', size, { sort: 'desc', filter: { label: 'Memory', min: [1, 2, 4, 8] } }),
      vps('vcpu', 'CPU', (n, { specs: s }) => `${n} ${s.arch === 'arm' ? 'Arm ' : ''}vCPU${s.cpu === 'dedicated' ? ', dedicated' : ''}`, { sort: 'desc', filter: { label: 'vCPUs', min: [2, 4, 8] } }),
      vps('disk_gb', 'Disk', (n, { specs: { disk_type: type } }) => `${size(n)}${type ? ` ${type === 'nvme' ? 'NVMe' : type.toUpperCase()}` : ''}`, { sort: 'desc', filter: { label: 'Disk', min: [20, 40, 80] } }),
      vps('traffic_tb', 'Traffic', (tb) => size(tb === 'unlimited' ? tb : tb * 1000), { sort: 'desc', filter: { label: 'Traffic a month', min: [1, 5, 10, 20] } }),
      vps('ipv4', 'IPv4', (v) => ({ included: 'Included', extra: 'Costs extra', none: 'None' })[v], { filter: { label: 'IPv4 included', is: 'included' } }),
      vps('port_mbps', 'Network port', (n) => (n >= 1000 ? `${n / 1000} Gbps` : `${n} Mbps`), { sort: 'desc', place: 'details' }),
      vps('arch', 'Processor', (v) => v, { place: 'none', filter: { label: 'Processor', options: { x86: 'x86', arm: 'Arm' } } }),
    ],
  },
  'ai-api': {
    group: 'AI',
    title: 'AI API tokens',
    heading: 'Cheapest AI API tokens',
    noun: ['AI model price', 'AI model prices'],
    blurb: 'Model prices per million tokens, input and output.',
    facetLabel: 'Provider',
    facets: (o) => [{ slug: slugify(o.provider), label: o.provider, phrase: `from ${o.provider}` }],
    sortNote: 'Sorted by a blend of three input tokens for each output token.',
    // Three input tokens for each output token is a common blend for comparing models.
    compare: (o) => toUsd((3 * o.specs.input_per_mtok + o.specs.output_per_mtok) / 4, o.price.currency),
    headline: (o) =>
      o.specs.input_per_mtok + o.specs.output_per_mtok === 0
        ? { price: 'Free', unit: '' }
        : { price: money(o.specs.input_per_mtok, o.price.currency), unit: 'per 1M input tokens' },
    defaultOrder: 'Blended price',
    tagKey: 'input_per_mtok',
    budget: { label: 'Blended price, 1M', max: [0, 0.1, 0.5, 1] },
    columns: [
      aiApi('input_per_mtok', 'Input, 1M', inCurrency, { price: true, sort: 'asc', place: 'none' }),
      aiApi('output_per_mtok', 'Output, 1M', inCurrency, { price: true, sort: 'asc' }),
      aiApi('cached_input_per_mtok', 'Cached, 1M', inCurrency, { price: true, sort: 'asc' }),
      aiApi('context_tokens', 'Context', tokens, { sort: 'desc', filter: { label: 'Context', min: [128_000, 200_000, 1_000_000] } }),
      aiApi('open_weights', 'Open weights', yesNo, { sort: 'desc', filter: { label: 'Open weights', is: true } }),
      aiApi('trains_on_data', 'Trains on data', yesNo, { sort: 'asc', filter: { label: 'Does not train on your data', is: false } }),
    ],
  },
  'ai-subscriptions': {
    group: 'AI',
    title: 'AI subscriptions',
    heading: 'Cheapest AI subscriptions',
    noun: ['AI subscription', 'AI subscriptions'],
    blurb: 'Flat monthly plans for chat and coding, and what they allow.',
    facetLabel: 'Used for',
    facets: ({ specs: { kind } }) =>
      (['assistant', 'coding'] as const)
        .filter((k) => kind === k || kind === 'both')
        .map((k) => ({ slug: k, label: KINDS[k], phrase: k === 'coding' ? 'for coding' : 'for chat' })),
    compare: usdPerMonth,
    headline: monthly,
    budget: MONTHLY,
    columns: [
      aiSubscriptions('kind', 'Used for', (v) => KINDS[v]),
      aiSubscriptions('usage', 'Allowance', (v) => v),
      aiSubscriptions('trains_on_data', 'Trains on data', yesNo, { sort: 'asc', filter: { label: 'Does not train on your data', is: false } }),
      aiSubscriptions('models', 'Models', (v) => v.join(', '), { place: 'details' }),
    ],
  },
  hosting: {
    group: 'Hosting',
    title: 'Hosting',
    heading: 'Free and cheap hosting',
    noun: ['hosting plan', 'hosting plans'],
    blurb: 'Static sites, Node.js, containers and functions.',
    facetLabel: 'Runs',
    facets: (o) =>
      o.specs.runs.map((r) => ({ slug: slugify(RUNTIMES[r]), label: RUNTIMES[r], phrase: `for ${r === 'static' || r === 'functions' ? RUNTIMES[r].toLowerCase() : RUNTIMES[r]}` })),
    compare: usdPerMonth,
    headline: monthly,
    budget: MONTHLY,
    columns: [
      hosting('runs', 'Runs', (v) => v.map((r) => RUNTIMES[r]).join(', ')),
      hosting('bandwidth_gb', 'Bandwidth', size, { sort: 'desc', filter: { label: 'Bandwidth a month', min: [10, 100, 500] } }),
      hosting('sleeps_when_idle', 'Sleeps when idle', yesNo, { sort: 'asc', filter: { label: 'Never sleeps', is: false, na: true } }),
      hosting('commercial_use', 'Commercial use', yesNo, { sort: 'desc', filter: { label: 'Commercial use allowed', is: true } }),
      hosting('custom_domain', 'Own domain', yesNo, { sort: 'desc', filter: { label: 'Own domain', is: true } }),
      hosting('ram_mb', 'RAM', (mb) => (mb >= 1024 ? `${mb / 1024} GB` : `${mb} MB`), { place: 'details', sort: 'desc' }),
      hosting('storage_gb', 'Storage', size, { place: 'details', sort: 'desc' }),
    ],
  },
  databases: {
    group: 'Backend',
    title: 'Databases',
    heading: 'Free and cheap databases',
    noun: ['database plan', 'database plans'],
    blurb: 'Hosted Postgres, MySQL, SQLite, Redis and more.',
    facetLabel: 'Engine',
    facets: ({ specs: { engine } }) =>
      engine === 'other' ? [] : [{ slug: slugify(ENGINES[engine]), label: ENGINES[engine], phrase: `for ${ENGINES[engine]}` }],
    compare: usdPerMonth,
    headline: monthly,
    budget: MONTHLY,
    columns: [
      databases('engine', 'Engine', (v) => ENGINES[v], { sort: 'asc' }),
      databases('storage_gb', 'Storage', size, { sort: 'desc', filter: { label: 'Storage', min: [0.5, 1, 5, 10] } }),
      databases('sleeps_when_idle', 'Sleeps when idle', yesNo, { place: 'details', sort: 'asc', filter: { label: 'Never sleeps', is: false, na: true } }),
      databases('backups', 'Backups', yesNo, { sort: 'desc', filter: { label: 'Backups included', is: true } }),
      databases('max_databases', 'Databases', quantity, { place: 'details', sort: 'desc' }),
    ],
  },
  storage: {
    group: 'Backend',
    title: 'Object storage',
    heading: 'Free and cheap object storage',
    noun: ['storage offer', 'storage offers'],
    blurb: 'File and backup storage, with download costs included in the comparison.',
    facetLabel: 'Region',
    facets: locationFacets,
    compare: storageCost,
    tie: (o) => amountOf(o.specs.included_gb),
    sortNote: 'Sorted by the monthly cost of storing 100 GB and downloading 100 GB. Request fees are not counted. Free plans with less space come first.',
    headline: (o) => (o.price.period === 'usage' ? { price: money(Math.round(storageCost(o) * 100) / 100), unit: 'a month for 100 GB' } : monthly(o)),
    budget: { label: 'Price for 100 GB', max: [0, 1, 5, 10] },
    columns: [
      storage('included_gb', 'Storage included', size, { sort: 'desc', filter: { label: 'Storage included', min: [5, 10, 100, 1000] } }),
      storage('stored_per_gb', 'Extra storage', (v, o) => `${inCurrency(v, o)} per GB`, { price: true, sort: 'asc' }),
      storage('included_download_gb', 'Downloads included', size, { sort: 'desc', filter: { label: 'Downloads included', min: [5, 10, 100, 1000] } }),
      storage('download_per_gb', 'Extra downloads', (v, o) => (v === 0 ? 'Free' : `${inCurrency(v, o)} per GB`), { price: true, sort: 'asc' }),
      storage('s3_compatible', 'S3-compatible', yesNo, { sort: 'desc', filter: { label: 'S3-compatible', is: true } }),
    ],
  },
  auth: {
    group: 'Backend',
    title: 'Auth',
    heading: 'Free and cheap auth',
    noun: ['auth plan', 'auth plans'],
    blurb: 'Sign-up and login services, by how many monthly active users they include.',
    facetLabel: 'Type',
    facets: () => [],
    compare: (o) => (o.price.period === 'usage' ? toUsd(10_000 * o.specs.extra_per_user!, o.price.currency) : usdPerMonth(o)),
    tie: (o) => amountOf(o.specs.users_included),
    sortNote: 'Sorted by price, then by users included. Pay-as-you-go offers are placed by the cost of 10,000 users a month.',
    headline: (o) => (o.price.period === 'usage' ? { price: money(toUsd(o.specs.extra_per_user!, o.price.currency)), unit: 'per user a month' } : monthly(o)),
    budget: MONTHLY,
    columns: [
      auth('users_included', 'Monthly users', quantity, { sort: 'desc', filter: { label: 'Users included', min: [10_000, 25_000, 50_000] } }),
      auth('extra_per_user', 'Extra user', inCurrency, { place: 'details', price: true, sort: 'asc' }),
      auth('social_login', 'Social login', yesNo, { sort: 'desc', filter: { label: 'Social login', is: true } }),
      auth('passkeys', 'Passkeys', yesNo, { sort: 'desc', filter: { label: 'Passkeys', is: true } }),
      auth('enterprise_sso', 'Enterprise SSO', (v) => ({ included: 'Included', extra: 'Costs extra', none: 'No' })[v], { filter: { label: 'Enterprise SSO', options: { included: 'Included', extra: 'Costs extra' } } }),
      auth('custom_domain', 'Own domain', yesNo, { sort: 'desc', filter: { label: 'Own domain', is: true } }),
    ],
  },
  email: {
    group: 'Backend',
    title: 'Email',
    heading: 'Free and cheap transactional email',
    noun: ['email plan', 'email plans'],
    blurb: 'Sending sign-up, receipt and password emails from your app.',
    facetLabel: 'Type',
    facets: () => [],
    compare: (o) => (o.price.period === 'usage' ? toUsd(10 * o.specs.extra_per_1000!, o.price.currency) : usdPerMonth(o)),
    tie: (o) => amountOf(o.specs.emails_per_month),
    sortNote: 'Sorted by price, then by emails included. Pay-as-you-go offers are placed by the cost of 10,000 emails a month.',
    headline: (o) => (o.price.period === 'usage' ? { price: money(toUsd(o.specs.extra_per_1000!, o.price.currency)), unit: 'per 1,000 emails' } : monthly(o)),
    budget: MONTHLY,
    columns: [
      email('emails_per_month', 'Emails a month', quantity, { sort: 'desc', filter: { label: 'Emails a month', min: [1000, 3000, 10_000, 50_000] } }),
      email('emails_per_day', 'Emails a day', quantity, { sort: 'desc', filter: { label: 'Emails a day', min: [100, 200, 1000] } }),
      email('extra_per_1000', 'Extra 1,000', inCurrency, { place: 'details', price: true, sort: 'asc' }),
      email('sending_domains', 'Domains', quantity, { sort: 'desc', filter: { label: 'Sending domains', min: [2, 5, 10] } }),
      email('log_days', 'Logs kept', days, { sort: 'desc', filter: { label: 'Days of logs', min: [3, 7, 30] } }),
    ],
  },
  ci: {
    group: 'Tools',
    title: 'CI minutes',
    heading: 'Free and cheap CI minutes',
    noun: ['CI plan', 'CI plans'],
    blurb: 'Hosted build machines, by minutes included and the price of the next one.',
    facetLabel: 'Builds on',
    facets: (o) => o.specs.os.map((s) => ({ slug: s, label: SYSTEMS[s], phrase: `for ${SYSTEMS[s]}` })),
    compare: (o) => (o.price.period === 'usage' ? toUsd(2000 * o.specs.extra_per_minute!, o.price.currency) : usdPerMonth(o)),
    tie: (o) => amountOf(o.specs.minutes_per_month),
    sortNote: 'Sorted by price, then by minutes included. Minutes are for the machine shown; larger ones use them up faster.',
    headline: (o) => (o.price.period === 'usage' ? { price: money(toUsd(o.specs.extra_per_minute!, o.price.currency)), unit: 'per minute' } : monthly(o)),
    budget: MONTHLY,
    columns: [
      ci('minutes_per_month', 'Minutes a month', quantity, { sort: 'desc', filter: { label: 'Minutes a month', min: [500, 1000, 2000, 3000] } }),
      ci('machine', 'Machine', (v) => v),
      ci('extra_per_minute', 'Extra minute', inCurrency, { price: true, sort: 'asc' }),
      ci('concurrent_jobs', 'Jobs at once', quantity, { sort: 'desc', filter: { label: 'Jobs at once', min: [2, 5, 10, 20] } }),
      ci('os', 'Builds on', (v) => v.map((o) => SYSTEMS[o]).join(', ')),
    ],
  },
  monitoring: {
    group: 'Tools',
    title: 'Monitoring',
    heading: 'Free and cheap monitoring',
    noun: ['monitoring plan', 'monitoring plans'],
    blurb: 'Know when your site is down, a cron job is late or your code throws errors.',
    facetLabel: 'Watches',
    facets: (o) => o.specs.watches.map((w) => ({ slug: slugify(WATCHES[w]), label: WATCHES[w], phrase: `for ${w === 'cron' ? 'cron jobs' : w}` })),
    compare: usdPerMonth,
    sortNote: 'Sorted by price. Plans with the same price are in alphabetical order, because they watch different things.',
    headline: monthly,
    budget: MONTHLY,
    columns: [
      monitoring('watches', 'Watches', (v) => v.map((w) => WATCHES[w]).join(', ')),
      onlyIf(watches('uptime', 'cron'), monitoring('monitors', 'Monitors', quantity, { sort: 'desc', filter: { label: 'Monitors', min: [10, 20, 50] } })),
      onlyIf(watches('uptime'), monitoring('interval_minutes', 'Checks every', (v) => (v < 1 ? `${Math.round(v * 60)} seconds` : `${v} min`), { sort: 'asc', filter: { label: 'Minutes between checks', max: [1, 3, 5] } })),
      onlyIf(watches('errors'), monitoring('errors_per_month', 'Errors a month', quantity, { place: 'details', sort: 'desc', filter: { label: 'Errors a month', min: [5000, 10_000, 100_000] } })),
      onlyIf(watches('logs'), monitoring('logs_gb', 'Logs a month', size, { place: 'details', sort: 'desc', filter: { label: 'Logs a month, GB', min: [5, 50, 100] } })),
      monitoring('retention_days', 'History', days, { sort: 'desc', filter: { label: 'Days of history', min: [7, 30, 90] } }),
      monitoring('users', 'Team members', quantity, { place: 'details', sort: 'desc', filter: { label: 'Team members', min: [2, 5] } }),
    ],
  },
  credits: {
    group: 'Credits',
    title: 'Credits',
    heading: 'Free credits and plans',
    noun: ['offer', 'offers'],
    blurb: 'For students and for startups without an investor: who qualifies, how much, and for how long.',
    facetLabel: 'Who it is for',
    facets: ({ specs: { for: who } }) => [{ slug: who, label: who === 'students' ? 'Students' : 'Startups', phrase: `for ${who}` }],
    compare: (o) => -toUsd(o.specs.worth ?? 0, o.price.currency),
    sortNote: 'Sorted by the largest credit first. Offers without a published amount come last.',
    headline: ({ specs: s, price }) =>
      s.worth ? { price: money(s.worth, price.currency), unit: 'in credits, at most' }
      : s.for === 'students' ? { price: 'Free', unit: 'for students' }
      : { price: 'Credits', unit: 'amount varies' },
    defaultOrder: 'Largest credit',
    columns: [
      credits('for', 'For', (v) => (v === 'students' ? 'Students' : 'Startups')),
      credits('eligibility', 'Who qualifies', (v) => v),
      credits('months', 'Lasts', (v) => `${v} months`, { sort: 'desc', filter: { label: 'Months', min: [6, 12, 24] } }),
      credits('renewable', 'Renewable', yesNo, { sort: 'desc', filter: { label: 'Renewable', is: true } }),
      credits('worth', 'Worth', inCurrency, { price: true, place: 'none', filter: { label: 'Worth, USD', min: [1000, 5000, 10_000] } }),
    ],
  },
  domains: {
    group: 'Hosting',
    title: 'Domains',
    heading: 'Cheapest domain registrars',
    noun: ['domain price', 'domain prices'],
    blurb: 'Registration, renewal and transfer prices by ending, and what five years cost.',
    facetLabel: 'Ending',
    facets: ({ specs: { tld } }) => [{ slug: slugify(tld), label: tld, phrase: `for ${tld}` }],
    sortNote:
      'Sorted by the total for five years. We calculate it: the first registration plus renewals at today’s price, which can change. Small ICANN fees and tax are not counted.',
    // Renewal decides the real cost, because first-year prices are often discounts.
    compare: (o) => toUsd(domainCost(o, DOMAIN_YEARS), o.price.currency),
    headline: (o) => {
      const years = domainTerm(o);
      if (!o.price.amount && !o.price.renewal) return { price: 'Free', unit: '' };
      return { price: money(domainCost(o, years), o.price.currency), unit: years === 1 ? 'to register' : `to register, ${years} years` };
    },
    defaultOrder: `${DOMAIN_YEARS}-year total`,
    tagKey: 'registration',
    budget: { label: `${DOMAIN_YEARS}-year total`, max: [0, 50, 75, 100] },
    columns: [
      domains('tld', 'Ending', (v) => v, { sort: 'asc' }),
      {
        key: 'registration', label: 'Registration', place: 'none', sort: 'asc',
        text: (o) => inCurrency(domainCost(o, domainTerm(o)), o),
        value: (o) => toUsd(domainCost(o, domainTerm(o)), o.price.currency),
      },
      {
        key: 'renewal', label: 'Renewal', sort: 'asc',
        text: (o) => `${inCurrency(o.price.renewal ?? 0, o)} a year`,
        value: ({ price: p }) => toUsd(p.renewal ?? 0, p.currency),
      },
      domains('transfer', 'Transfer', inCurrency, { price: true, sort: 'asc' }),
      {
        // The default order, so it shares its key.
        key: 'price', label: `${DOMAIN_YEARS}-year total`, sort: 'asc',
        text: (o) => inCurrency(domainCost(o, DOMAIN_YEARS), o),
        value: (o) => toUsd(domainCost(o, DOMAIN_YEARS), o.price.currency),
      },
      domains('whois_privacy', 'WHOIS privacy', (v) => ({ free: 'Free', partial: 'Partial', extra: 'Costs extra', none: 'None' })[v], { filter: { label: 'Free WHOIS privacy', is: 'free' } }),
    ],
  },
};

/** An offer with everything a page needs already worked out. */
export interface Item {
  id: string;
  category: Category;
  offer: Offer;
  sort: number;
  tie: number;
  headline: { price: string; unit: string };
  unitPrice?: number;
  cells: { key: string; label: string; text: string; place?: 'details' | 'none' | undefined }[];
  /** What the row is sorted and filtered by. */
  values: Record<string, Value>;
  facets: Facet[];
}

/** Pages with fewer offers than this are not published: thin pages help nobody. */
const MIN_OFFERS = 4;
const MIN_PROVIDERS = 3;

export const isWorthAPage = (items: Item[]) =>
  items.length >= MIN_OFFERS && new Set(items.map((i) => i.offer.provider)).size >= MIN_PROVIDERS;

export const categoryInfo = (category: Category) => definitions[category];

/** All current offers in a category, cheapest first, with sold-out ones last. */
export async function getItems(category: Category): Promise<Item[]> {
  const def = definitions[category] as unknown as Definition<Category>;
  const entries = (await getCollection(category)).filter(({ data }) => !data.ended);
  return entries
    .map(({ id, data }) => {
      const offer = data as Offer;
      const facets = def.facets(offer);
      return {
        id,
        category,
        offer,
        sort: def.compare(offer),
        tie: def.tie?.(offer) ?? 0,
        headline: def.headline(offer),
        unitPrice: def.unitPrice?.value(offer),
        cells: def.columns.map(({ key, label, text, place }) => ({ key, label, text: text(offer), place })),
        values: {
          ...Object.fromEntries(def.columns.map(({ key, value }) => [key, value(offer)])),
          price: def.compare(offer),
          unit: def.unitPrice?.value(offer),
          name: `${offer.provider} ${offer.name}`,
          checked: offer.verified,
          area: facets.map((f) => f.slug),
          card_required: offer.card_required ?? (offer.not_applicable?.includes('card_required') ? null : undefined),
          monthly: !upfront(offer),
          in_stock: offer.availability !== 'sold-out',
        },
        facets,
      };
    })
    .sort(
      (a, b) =>
        Number(a.offer.availability === 'sold-out') - Number(b.offer.availability === 'sold-out') ||
        a.sort - b.sort ||
        b.tie - a.tie ||
        a.id.localeCompare(b.id),
    );
}

export interface FacetPage {
  facet: Facet;
  items: Item[];
}

/** Facets with enough offers for their own page, broad ones first, then alphabetical. */
export function facetPages(items: Item[]): FacetPage[] {
  const pages = new Map<string, FacetPage>();
  for (const item of items) {
    for (const facet of item.facets) {
      const page = pages.get(facet.slug) ?? { facet, items: [] };
      page.items.push(item);
      pages.set(facet.slug, page);
    }
  }
  return [...pages.values()]
    .filter((p) => isWorthAPage(p.items))
    .sort((a, b) => Number(b.facet.broad ?? false) - Number(a.facet.broad ?? false) || a.facet.label.localeCompare(b.facet.label));
}

export async function getAll() {
  return Promise.all(CATEGORIES.map(async (category) => ({ category, info: definitions[category], items: await getItems(category) })));
}

export const lastVerified = (items: Item[]) => items.map((i) => i.offer.verified).sort().at(-1)!;
export const REPO = 'https://github.com/jingcheng-chen/thepoordev';
