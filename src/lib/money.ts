import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import type { Offer } from './schema';

type Currency = Offer['price']['currency'];

export const fx = parse(readFileSync('data/fx.yaml', 'utf8')) as {
  source: string;
  date: string;
  per_eur: Record<Currency, number>;
};

export const toUsd = (amount: number, currency: Currency) => (amount / fx.per_eur[currency]) * fx.per_eur.USD;

export function money(amount: number, currency: Currency = 'USD'): string {
  const whole = Number.isInteger(amount);
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: whole ? 0 : 2,
    // Token prices go below a cent.
    maximumFractionDigits: amount > 0 && amount < 0.1 ? 4 : 2,
  }).format(amount);
}

const PERIOD = { month: 'per month', year: 'per year', once: 'once', usage: '' } as const;

/** The price exactly as the provider lists it, such as "€2.21 per month, VAT included". */
export function listedPrice({ price }: Offer): string {
  if (price.amount === undefined) return 'Pay as you go';
  if (price.amount === 0) return 'Free';
  const tax = price.tax_included === undefined ? '' : price.tax_included ? ', VAT included' : ', plus VAT';
  return `${money(price.amount, price.currency)} ${PERIOD[price.period]}${tax}`;
}

/** Where paying starts, such as "Pro, $20 per month". */
export function upgradePrice({ upgrade }: Offer): string | undefined {
  if (!upgrade) return undefined;
  return `${upgrade.name}, ${upgrade.amount === undefined ? 'pay as you go' : `${money(upgrade.amount, upgrade.currency)} ${PERIOD[upgrade.period]}`}`;
}

/** Cost in USD per month, spread over the paid term, so yearly and monthly plans can be compared. */
export function usdPerMonth({ price }: Offer): number {
  const usd = toUsd(price.amount ?? 0, price.currency);
  return price.period === 'year' ? usd / 12 : usd;
}

/** What you have to pay on day one to get the listed price, when that is more than one month. */
export function upfront({ price }: Offer): string | undefined {
  if (!price.amount) return undefined;
  const months = price.commitment_months ?? (price.period === 'year' ? 12 : 1);
  if (months <= 1 || price.period === 'usage' || price.period === 'once') return undefined;
  const total = price.period === 'year' ? price.amount * (months / 12) : price.amount * months;
  return `${money(Math.round(total * 100) / 100, price.currency)} up front for ${months} months`;
}
