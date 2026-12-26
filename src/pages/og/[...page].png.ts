import type { APIRoute, GetStaticPaths } from 'astro';
import { facetPages, getAll, isWorthAPage, lastVerified, type Item } from '../../lib/categories';
import { comparisonSlug, readComparisons } from '../../lib/comparisons';
import { longDate } from '../../lib/dates';
import { money } from '../../lib/money';
import { drawPreview, type Card, type Preview } from '../../lib/og';
import { getStacks } from '../../lib/stack-pages';

const card = ({ offer, headline }: Item): Card => ({ price: headline.price, unit: headline.unit, name: `${offer.provider} ${offer.name}` });
const checked = (date: string) => `Checked ${longDate(date)}`;

/** The first offer on the page, then paid ones before free ones, each from a different provider. */
function highlights(items: Item[]): Card[] {
  const open = items.filter((i) => i.offer.availability !== 'sold-out');
  const isFree = (i: Item) => i.headline.price === 'Free';
  const picked: Item[] = [];
  for (const item of [...open.slice(0, 1), ...open.filter((i) => !isFree(i)), ...open.filter(isFree)]) {
    if (picked.length < 3 && !picked.some((p) => p.offer.provider === item.offer.provider)) picked.push(item);
  }
  return picked.map(card);
}

export const getStaticPaths = (async () => {
  const all = await getAll();
  const items = new Map<string, Item>(all.flatMap(({ category, items }) => items.map((item) => [`${category}/${item.id}`, item] as const)));
  const pages: [page: string, preview: Preview][] = [];

  for (const { category, info, items } of all.filter((c) => isWorthAPage(c.items))) {
    pages.push([category, { title: info.heading, cards: highlights(items), note: checked(lastVerified(items)) }]);
    for (const { facet, items: some } of facetPages(items)) {
      pages.push([`${category}/${facet.slug}`, { title: `${info.heading} ${facet.phrase}`, cards: highlights(some), note: checked(lastVerified(some)) }]);
    }
  }
  for (const { id, stack, parts, monthly, checked: date } of await getStacks()) {
    const names = [...new Set(parts.filter((p) => !p.part.optional).map((p) => p.item.offer.provider))];
    pages.push([`stacks/${id}`, {
      title: stack.title,
      cards: [{ price: money(monthly, stack.budget.currency), unit: 'a month in total', name: names.join(' + ') }],
      note: checked(date),
    }]);
  }
  for (const pair of readComparisons().data ?? []) {
    const sides = [items.get(pair.a.offer)!, items.get(pair.b.offer)!];
    pages.push([`compare/${comparisonSlug(pair)}`, { title: `${pair.a.name} vs ${pair.b.name}`, cards: sides.map(card), note: checked(lastVerified(sides)) }]);
  }
  return pages.map(([page, preview]) => ({ params: { page }, props: preview }));
}) satisfies GetStaticPaths;

export const GET: APIRoute<Preview> = async ({ props }) =>
  new Response(await drawPreview(props), { headers: { 'Content-Type': 'image/png' } });
