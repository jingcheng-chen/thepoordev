/** Stacks with their offers looked up, cheapest first. */
import { getCollection } from 'astro:content';
import { getAll, type Item } from './categories';
import type { Stack } from './schema';
import { stackProblems, totals } from './stacks';

export interface StackPage {
  id: string;
  stack: Stack;
  parts: { part: Stack['parts'][number]; item: Item; alternatives: Item[] }[];
  monthly: number;
  dayOne: number;
  /** The oldest check among its offers: the page is only as fresh as that. */
  checked: string;
}

export async function getStacks(): Promise<StackPage[]> {
  const items = new Map<string, Item>((await getAll()).flatMap(({ category, items }) => items.map((item) => [`${category}/${item.id}`, item] as const)));
  const find = (ref: string) => items.get(ref)?.offer;
  return (await getCollection('stacks'))
    .map(({ id, data: stack }) => {
      const problems = stackProblems(stack, find);
      if (problems.length) throw new Error(`data/stacks/${id}.yaml: ${problems.join('; ')}`);
      const parts = stack.parts.map((part) => ({
        part,
        item: items.get(part.offer)!,
        alternatives: (part.alternatives ?? []).map((ref) => items.get(ref)!),
      }));
      return { id, stack, parts, ...totals(stack, find), checked: parts.map((p) => p.item.offer.verified).sort()[0]! };
    })
    .sort((a, b) => a.monthly - b.monthly || a.id.localeCompare(b.id));
}
