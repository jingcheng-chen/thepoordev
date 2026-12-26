/** How each category is titled, compared and filtered. Adding a facet value here or in data/ creates its page. */
import { getCollection } from 'astro:content';
import { COUNTRIES } from './countries';
import { money, toUsd, usdPerMonth } from './money';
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
  /** The large price and its unit. */
  headline: (offer: Offer<C>) => { price: string; unit: string };
  /** Unit price, as on a supermarket shelf label. */
  unitPrice?: { label: string; value: (offer: Offer<C>) => number };
  cells: (offer: Offer<C>) => [label: string, value: string][];
}

const amountOf = (value: number | 'unlimited' | undefined) => (value === 'unlimited' ? Infinity : (value ?? 0));
const quantity = (value: number | 'unlimited' | undefined) =>
  value === undefined ? 'Unknown' : value === 'unlimited' ? 'Unlimited' : value.toLocaleString('en-US');
const yesNo = (value: boolean | undefined) => (value === undefined ? 'Unknown' : value ? 'Yes' : 'No');
const size = (gb: number) => (gb >= 1000 ? `${gb / 1000} TB` : gb < 0.1 ? `${gb * 1000} MB` : `${gb} GB`);
const orUnknown = (value: string | undefined) => value ?? 'Unknown';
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
    cells: ({ specs: s }) => [
      ['RAM', size(s.ram_gb)],
      ['CPU', `${s.vcpu} ${s.arch === 'arm' ? 'Arm ' : ''}vCPU${s.cpu === 'dedicated' ? ', dedicated' : ''}`],
      ['Disk', `${size(s.disk_gb)}${s.disk_type ? ` ${s.disk_type === 'nvme' ? 'NVMe' : s.disk_type.toUpperCase()}` : ''}`],
      ['Traffic', s.traffic_tb === undefined ? 'Unknown' : s.traffic_tb === 'unlimited' ? 'Unlimited' : size(s.traffic_tb * 1000)],
      ['IPv4', { included: 'Included', extra: 'Costs extra', none: 'None' }[s.ipv4]],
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
    cells: ({ specs: s, price }) => [
      ['Output, 1M', money(s.output_per_mtok, price.currency)],
      ['Cached, 1M', s.cached_input_per_mtok === undefined ? 'Unknown' : money(s.cached_input_per_mtok, price.currency)],
      ['Context', s.context_tokens ? `${new Intl.NumberFormat('en-US', { notation: 'compact' }).format(s.context_tokens)} tokens` : 'Unknown'],
      ['Open weights', yesNo(s.open_weights)],
      ['Trains on data', yesNo(s.trains_on_data)],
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
    cells: ({ specs: s }) => [
      ['Used for', KINDS[s.kind]],
      ['Allowance', s.usage],
      ['Trains on data', yesNo(s.trains_on_data)],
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
    cells: ({ specs: s }) => [
      ['Runs', s.runs.map((r) => RUNTIMES[r]).join(', ')],
      ['Bandwidth', s.bandwidth_gb === undefined ? 'Unknown' : s.bandwidth_gb === 'unlimited' ? 'Unlimited' : size(s.bandwidth_gb)],
      ['Sleeps when idle', yesNo(s.sleeps_when_idle)],
      ['Commercial use', yesNo(s.commercial_use)],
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
    cells: ({ specs: s }) => [
      ['Engine', ENGINES[s.engine]],
      ['Storage', orUnknown(s.storage_gb === undefined ? undefined : size(s.storage_gb))],
      ['Sleeps when idle', yesNo(s.sleeps_when_idle)],
      ['Backups', yesNo(s.backups)],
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
    cells: ({ specs: s, price }) => [
      ['Storage included', s.included_gb === undefined ? (price.period === 'usage' ? 'None' : 'Unknown') : s.included_gb === 'unlimited' ? 'Unlimited' : size(s.included_gb)],
      ['Extra storage', s.stored_per_gb === undefined ? 'Not listed' : `${money(s.stored_per_gb, price.currency)} per GB`],
      ['Downloads included', s.included_download_gb === undefined ? (price.period === 'usage' ? 'None' : 'Unknown') : s.included_download_gb === 'unlimited' ? 'Unlimited' : size(s.included_download_gb)],
      ['Extra downloads', s.download_per_gb === undefined ? 'Not listed' : s.download_per_gb === 0 ? 'Free' : `${money(s.download_per_gb, price.currency)} per GB`],
      ['S3-compatible', yesNo(s.s3_compatible)],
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
    cells: ({ specs: s, price }) => [
      ['Monthly users', quantity(s.users_included)],
      ['Extra user', s.extra_per_user === undefined ? 'Not listed' : money(s.extra_per_user, price.currency)],
      ['Social login', yesNo(s.social_login)],
      ['Passkeys', yesNo(s.passkeys)],
      ['Enterprise SSO', s.enterprise_sso ? { included: 'Included', extra: 'Costs extra', none: 'No' }[s.enterprise_sso] : 'Unknown'],
      ['Own domain', yesNo(s.custom_domain)],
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
    cells: ({ specs: s, price }) => [
      ['Emails a month', quantity(s.emails_per_month)],
      ['Emails a day', quantity(s.emails_per_day)],
      ['Extra 1,000', s.extra_per_1000 === undefined ? 'Not listed' : money(s.extra_per_1000, price.currency)],
      ['Domains', quantity(s.sending_domains)],
      ['Logs kept', s.log_days === undefined ? 'Unknown' : `${s.log_days} ${s.log_days === 1 ? 'day' : 'days'}`],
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
    cells: ({ specs: s, price }) => [
      ['Minutes a month', quantity(s.minutes_per_month)],
      ['Machine', s.machine],
      ['Extra minute', s.extra_per_minute === undefined ? 'Not listed' : money(s.extra_per_minute, price.currency)],
      ['Jobs at once', quantity(s.concurrent_jobs)],
      ['Builds on', s.os.map((o) => SYSTEMS[o]).join(', ')],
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
    cells: ({ specs: s }) => [
      ['Watches', s.watches.map((w) => WATCHES[w]).join(', ')],
      ['Monitors', s.watches.includes('uptime') || s.watches.includes('cron') ? quantity(s.monitors) : 'None'],
      ['Checks every', !s.watches.includes('uptime') ? 'No checks' : s.interval_minutes === undefined ? 'Unknown' : `${s.interval_minutes} min`],
      ['Errors a month', s.watches.includes('errors') ? quantity(s.errors_per_month) : 'None'],
      ['Logs a month', !s.watches.includes('logs') ? 'None' : s.logs_gb === undefined ? 'Unknown' : s.logs_gb === 'unlimited' ? 'Unlimited' : size(s.logs_gb)],
      ['History', s.retention_days === undefined ? 'Unknown' : `${s.retention_days} days`],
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
    cells: ({ specs: s }) => [
      ['For', s.for === 'students' ? 'Students' : 'Startups'],
      ['Who qualifies', s.eligibility],
      ['Lasts', s.months === undefined ? 'Unknown' : `${s.months} months`],
      ['Renewable', yesNo(s.renewable)],
    ],
  },
  domains: {
    group: 'Hosting',
    title: 'Domains',
    heading: 'Cheapest domain registrars',
    noun: ['domain price', 'domain prices'],
    blurb: 'First-year and renewal prices, by ending.',
    facetLabel: 'Ending',
    facets: ({ specs: { tld } }) => [{ slug: slugify(tld), label: tld, phrase: `for ${tld}` }],
    sortNote: 'Sorted by the average yearly cost over three years, because first-year prices are often discounts.',
    // Renewal decides the real cost, so compare the average year over three years.
    compare: ({ price: p }) => toUsd(((p.amount ?? 0) + 2 * (p.renewal ?? p.amount ?? 0)) / 3, p.currency),
    headline: ({ price: p }) => (p.amount || p.renewal ? { price: money(p.amount ?? 0, p.currency), unit: 'first year' } : { price: 'Free', unit: '' }),
    cells: ({ specs: s, price }) => [
      ['Ending', s.tld],
      ['Renewal', `${money(price.renewal ?? 0, price.currency)} a year`],
      ['Transfer', s.transfer === undefined ? 'Unknown' : money(s.transfer, price.currency)],
      ['WHOIS privacy', s.whois_privacy ? { free: 'Free', extra: 'Costs extra', none: 'None' }[s.whois_privacy] : 'Unknown'],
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
  cells: [string, string][];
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
      return {
        id,
        category,
        offer,
        sort: def.compare(offer),
        tie: def.tie?.(offer) ?? 0,
        headline: def.headline(offer),
        unitPrice: def.unitPrice?.value(offer),
        cells: def.cells(offer),
        facets: def.facets(offer),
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
