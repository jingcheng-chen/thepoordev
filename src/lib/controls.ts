/** The sort choices and filters shown above a table. Choices that would not change anything are left out. */
import { categoryInfo, type Filter, type Item } from './categories';
import type { Category } from './schema';

export interface SortChoice {
  key: string;
  label: string;
  /** The direction to start with. */
  dir: 'asc' | 'desc';
  /** What the two directions are called. */
  asc: string;
  desc: string;
}

export interface Control {
  key: string;
  label: string;
  /** How a row's value is tested. "is" is a checkbox, the others are drop-downs. */
  test: 'min' | 'max' | 'has' | 'is';
  options: { value: string; label: string }[];
  na: boolean;
}

const number = (n: number) => n.toLocaleString('en-US');
const NUMBERS = { asc: 'Lowest first', desc: 'Highest first' };
const NAMES = { asc: 'A to Z', desc: 'Z to A' };

const UNITS: Record<string, (n: number) => string> = {
  ram_gb: (n) => `${n} GB`,
  disk_gb: (n) => `${n} GB`,
  traffic_tb: (n) => `${n} TB`,
  bandwidth_gb: (n) => `${n} GB`,
  storage_gb: (n) => (n < 1 ? `${n * 1000} MB` : `${n} GB`),
  included_gb: (n) => (n >= 1000 ? `${n / 1000} TB` : `${n} GB`),
  included_download_gb: (n) => (n >= 1000 ? `${n / 1000} TB` : `${n} GB`),
  context_tokens: (n) => (n >= 1_000_000 ? `${n / 1_000_000}M` : `${n / 1000}K`),
  price: (n) => `$${n}`,
};

function control(key: string, filter: Filter, items: Item[]): Control | undefined {
  const { label } = filter;
  const values = items.map((i) => i.values[key]);
  const unit = UNITS[key] ?? number;
  const useful = (matches: (value: unknown) => boolean) => {
    const n = values.filter(matches).length;
    return n > 0 && n < items.length;
  };
  const base = { key, label, na: 'na' in filter && filter.na === true };
  if ('is' in filter) {
    const matches = (v: unknown) => v === filter.is || (v === null && base.na);
    return useful(matches) ? { ...base, test: 'is', options: [{ value: String(filter.is), label }] } : undefined;
  }
  const options =
    'min' in filter ? filter.min.filter((n) => useful((v) => typeof v === 'number' && v >= n)).map((n) => ({ value: String(n), label: `${unit(n)} or more` }))
    : 'max' in filter ? filter.max.filter((n) => useful((v) => typeof v === 'number' && v <= n)).map((n) => ({ value: String(n), label: n === 0 ? 'Free' : `Up to ${unit(n)}` }))
    : Object.entries(filter.options).filter(([value]) => useful((v) => v === value)).map(([value, label]) => ({ value, label }));
  return options.length ? { ...base, test: 'min' in filter ? 'min' : 'max' in filter ? 'max' : 'has', options } : undefined;
}

export function controlsFor(category: Category, items: Item[]) {
  const info = categoryInfo(category);
  const columns = info.columns as { key: string; label: string; sort?: 'asc' | 'desc'; filter?: Filter }[];

  const sorts: SortChoice[] = [
    { key: 'price', label: info.defaultOrder ?? 'Price', dir: 'asc', ...(category === 'credits' ? { asc: 'Highest first', desc: 'Lowest first' } : NUMBERS) },
    ...(info.unitPrice ? [{ key: 'unit', label: `Price ${info.unitPrice.label}`, dir: 'asc', ...NUMBERS } as const] : []),
    ...columns.flatMap(({ key, label, sort }): SortChoice[] => {
      const known = items.map((i) => i.values[key]).filter((v) => v !== undefined && v !== null);
      if (key === 'price' || !sort || new Set(known).size < 2) return [];
      const kind = typeof known[0];
      return [{ key, label, dir: sort, ...(kind === 'boolean' ? { asc: 'No first', desc: 'Yes first' } : kind === 'string' ? NAMES : NUMBERS) }];
    }),
    { key: 'name', label: 'Name', dir: 'asc', ...NAMES },
    { key: 'checked', label: 'Last checked', dir: 'desc', asc: 'Oldest first', desc: 'Newest first' },
  ];

  const filters = [
    ...(info.budget ? [control('price', info.budget, items)] : []),
    ...columns.map(({ key, filter }) => filter && control(key, filter, items)),
    control('card_required', { label: 'No card needed', is: false }, items),
    ...(category === 'domains' ? [] : [control('monthly', { label: 'No payment up front', is: true }, items)]),
    control('in_stock', { label: 'Hide sold out', is: true }, items),
  ].filter((c) => c !== undefined);

  return { sorts, selects: filters.filter((c) => c.test !== 'is'), checks: filters.filter((c) => c.test === 'is') };
}
