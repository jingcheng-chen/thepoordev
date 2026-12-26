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

interface Definition<C extends Category> {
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
  /** The large price and its unit. */
  headline: (offer: Offer<C>) => { price: string; unit: string };
  /** Unit price, as on a supermarket shelf label. */
  unitPrice?: { label: string; value: (offer: Offer<C>) => number };
  cells: (offer: Offer<C>) => [label: string, value: string][];
}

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

const RUNTIMES = {
  static: 'Static sites', node: 'Node.js', python: 'Python', docker: 'Docker', functions: 'Functions', php: 'PHP',
} as const;
const ENGINES = {
  postgres: 'Postgres', mysql: 'MySQL', sqlite: 'SQLite', mongodb: 'MongoDB', redis: 'Redis', kv: 'Key-value', other: 'Other',
} as const;
const KINDS = { assistant: 'Chat assistant', coding: 'Coding', both: 'Chat and coding' } as const;

const definitions: { [C in Category]: Definition<C> } = {
  vps: {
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
    title: 'AI API tokens',
    heading: 'Cheapest AI API tokens',
    noun: ['AI model price', 'AI model prices'],
    blurb: 'Model prices per million tokens, input and output.',
    facetLabel: 'Provider',
    facets: (o) => [{ slug: slugify(o.provider), label: o.provider, phrase: `from ${o.provider}` }],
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
  domains: {
    title: 'Domains',
    heading: 'Cheapest domain registrars',
    noun: ['domain price', 'domain prices'],
    blurb: 'First-year and renewal prices, by ending.',
    facetLabel: 'Ending',
    facets: ({ specs: { tld } }) => [{ slug: slugify(tld), label: tld, phrase: `for ${tld}` }],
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
