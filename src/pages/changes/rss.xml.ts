import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { categoryInfo } from '../../lib/categories';
import { getChanges } from '../../lib/changes';

export async function GET({ site }: APIContext) {
  const changes = await getChanges();
  return rss({
    title: 'thepoor.dev: what changed',
    description: 'Price and free tier changes across cheap and free developer services.',
    site: site!,
    // Keeps a slash from being added after the #anchor.
    trailingSlash: false,
    items: changes.slice(0, 100).map((c) => ({
      title: `${c.name}: ${c.label.toLowerCase()}`,
      description: `${c.text}.`,
      link: `/changes/#${c.key}`,
      pubDate: new Date(`${c.date}T00:00:00Z`),
      categories: [categoryInfo(c.category).title],
    })),
  });
}
