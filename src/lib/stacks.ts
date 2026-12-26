/** Costs and rules for data/stacks/. Used by the site and by `npm run validate`, so it does not import Astro. */
import { convert, firstPayment } from './money.ts';
import type { Offer, Stack } from './schema.ts';

type Part = Stack['parts'][number];
type Currency = Stack['budget']['currency'];
export type FindOffer = (ref: string) => Offer | undefined;

/** What a part costs per month once any first-period discount is over. */
export function monthlyCost(part: Part, { price, specs }: Offer, currency: Currency): number {
  const listed = price.renewal ?? price.amount ?? 0;
  const tokens =
    part.mtok && 'input_per_mtok' in specs ? part.mtok.input * specs.input_per_mtok + part.mtok.output * specs.output_per_mtok : undefined;
  const monthly = tokens ?? part.estimate ?? (price.period === 'year' ? listed / 12 : price.period === 'month' ? listed : 0);
  return convert(monthly, price.currency, currency);
}

export function totals(stack: Stack, find: FindOffer) {
  const { currency } = stack.budget;
  let monthly = 0;
  let dayOne = 0;
  for (const part of stack.parts) {
    if (part.optional) continue;
    const offer = find(part.offer)!;
    monthly += monthlyCost(part, offer, currency);
    dayOne += convert(firstPayment(offer.price), offer.price.currency, currency);
  }
  const cents = (value: number) => Math.round(value * 100) / 100;
  return { monthly: cents(monthly), dayOne: cents(dayOne) };
}

/** Why a stack cannot be published, if anything. */
export function stackProblems(stack: Stack, find: FindOffer): string[] {
  const problems: string[] = [];
  let complete = true;
  for (const part of stack.parts) {
    for (const ref of [part.offer, ...(part.alternatives ?? [])]) {
      const offer = find(ref);
      if (!offer) {
        problems.push(`${ref} does not exist or is not valid`);
        if (ref === part.offer) complete = false;
        continue;
      }
      if (offer.ended) problems.push(`${ref} has ended`);
      if (offer.availability === 'sold-out') problems.push(`${ref} is sold out`);
      if (stack.commercial && 'runs' in offer.specs && offer.specs.commercial_use !== true) {
        problems.push(`${ref} is not confirmed to allow commercial use, and the stack says commercial: true`);
      }
    }
    if (find(part.offer)?.price.period === 'usage' && part.estimate === undefined && part.mtok === undefined) {
      problems.push(`${part.offer} is pay-as-you-go, so it needs assumes and either estimate or, for AI models, mtok`);
    }
    if (part.mtok && !part.offer.startsWith('ai-api/')) problems.push(`${part.offer} is not an AI model, so use estimate instead of mtok`);
  }
  if (complete) {
    const { monthly } = totals(stack, find);
    const { amount, currency } = stack.budget;
    if (monthly > amount) problems.push(`costs ${monthly} ${currency} a month, over its budget of ${amount} ${currency}`);
  }
  return problems;
}
