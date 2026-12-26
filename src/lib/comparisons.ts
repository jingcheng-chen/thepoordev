/** The pairs in data/comparisons.yaml. Used by the site and by `npm run validate`, so it does not import Astro. */
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { comparisonsSchema, type Comparison } from './schema.ts';
import type { FindOffer } from './stacks.ts';

const slugify = (name: string) => name.toLowerCase().replaceAll('.', '-').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** One address per pair: the two names in alphabetical order. */
export const comparisonSlug = ({ a, b }: Comparison) => `${slugify(a.name)}-vs-${slugify(b.name)}`;

export const readComparisons = () => comparisonsSchema.safeParse(parse(readFileSync('data/comparisons.yaml', 'utf8')));

/** Why the pairs cannot be published, if anything. */
export function comparisonProblems(comparisons: Comparison[], find: FindOffer): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const pair of comparisons) {
    const slug = comparisonSlug(pair);
    const { a, b } = pair;
    if (slugify(a.name) >= slugify(b.name)) problems.push(`${slug}: put the names in alphabetical order`);
    if (seen.has(slug)) problems.push(`${slug}: is listed twice`);
    seen.add(slug);
    if (a.offer.split('/')[0] !== b.offer.split('/')[0]) problems.push(`${slug}: both offers must be in the same category`);
    for (const ref of [a.offer, b.offer]) {
      const offer = find(ref);
      if (!offer) problems.push(`${slug}: ${ref} does not exist or is not valid`);
      else if (offer.ended) problems.push(`${slug}: ${ref} has ended`);
    }
  }
  return problems;
}

export interface ComparisonLink {
  slug: string;
  title: string;
  offers: [string, string];
}

/** Links to the pairs, for the offers and category pages. */
export function comparisonLinks(): ComparisonLink[] {
  const pairs = readComparisons();
  if (!pairs.success) throw new Error(`data/comparisons.yaml: ${pairs.error.message}`);
  return pairs.data.map((pair) => ({
    slug: comparisonSlug(pair),
    title: `${pair.a.name} vs ${pair.b.name}`,
    offers: [pair.a.offer, pair.b.offer],
  }));
}
