import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import type { Offer } from './schema';

type Currency = Offer['price']['currency'];

export const fx = parse(readFileSync('data/fx.yaml', 'utf8')) as {
  source: string;
  date: string;
  per_eur: Record<Currency, number>;
};

export const convert = (amount: number, from: Currency, to: Currency) => (amount / fx.per_eur[from]) * fx.per_eur[to];
export const toUsd = (amount: number, currency: Currency) => convert(amount, currency, 'USD');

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
  const { name, amount, currency, period } = upgrade;
  if (amount !== undefined) return `${name}, ${money(amount, currency)} ${PERIOD[period]}`;
  // Some providers use it as the plan's name.
  return /pay as you go/i.test(name) ? name : `${name}, pay as you go`;
}

/** Cost in USD per month, spread over the paid term, so yearly and monthly plans can be compared. */
export function usdPerMonth({ price }: Offer): number {
  const usd = toUsd(price.amount ?? 0, price.currency);
  return price.period === 'year' ? usd / 12 : usd;
}

/** Months covered by the first payment. */
const paidMonths = ({ commitment_months, period }: Offer['price']) =>
  period === 'usage' || period === 'once' ? 1 : (commitment_months ?? (period === 'year' ? 12 : 1));

/** The first payment, in the offer's currency. Pay-as-you-go is billed later, so it is 0. */
export const firstPayment = (price: Offer['price']) =>
  (price.amount ?? 0) * (price.period === 'year' ? paidMonths(price) / 12 : paidMonths(price));

/** Years you must register a domain for. */
export const domainTerm = ({ price }: Offer<'domains'>) => (price.commitment_months ?? 12) / 12;

/** Holding a domain for some years: the first term at the registration price, then today's renewal price. In the offer's currency. */
export function domainCost(offer: Offer<'domains'>, years: number): number {
  const { amount = 0, renewal = amount } = offer.price;
  const first = Math.min(years, offer.specs.first_price_years ?? domainTerm(offer));
  return Math.round((first * amount + (years - first) * renewal) * 100) / 100;
}

/** What you have to pay on day one to get the listed price, when that is more than one month. */
export function upfront({ price }: Offer): string | undefined {
  const months = paidMonths(price);
  if (!price.amount || months <= 1) return undefined;
  return `${money(Math.round(firstPayment(price) * 100) / 100, price.currency)} up front for ${months} months`;
}
