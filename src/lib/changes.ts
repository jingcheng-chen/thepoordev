/** What changed in the data, for /changes/, its RSS feed and each offer's details. */
import { getCollection } from 'astro:content';
import { CATEGORIES, type Category, type Change, type Offer } from './schema';

export interface Entry {
  /** Unique and stable, so feed readers do not show an entry twice. */
  key: string;
  date: string;
  label: string;
  /** Bad news for the reader: it costs more, gives less or is gone. */
  worse: boolean;
  text: string;
}

export interface FeedEntry extends Entry {
  category: Category;
  id: string;
  name: string;
  ended: boolean;
}

const LABELS: Record<Exclude<Change['kind'], 'correction'>, string> = {
  'price-up': 'Price up',
  'price-down': 'Price down',
  'limits-cut': 'Limits cut',
  'limits-raised': 'Limits raised',
  changed: 'Changed',
};

const newestFirst = (a: Entry, b: Entry) => b.date.localeCompare(a.date) || a.key.localeCompare(b.key);

/** Changes to one offer, newest first. Corrections of our own mistakes are not news. */
export function changesTo(category: Category, id: string, offer: Offer): Entry[] {
  const key = (date: string, kind: string) => `${category}-${id}-${date}-${kind}`;
  const entries: Entry[] = (offer.history ?? []).flatMap(({ date, kind, before, after }) =>
    kind === 'correction'
      ? []
      : [{ key: key(date, kind), date, label: LABELS[kind], worse: kind === 'price-up' || kind === 'limits-cut', text: `${before}, now ${after}` }],
  );
  if (offer.ended) entries.push({ key: key(offer.ended, 'ended'), date: offer.ended, label: 'Ended', worse: true, text: 'No longer offered' });
  return entries.sort(newestFirst);
}

/** Every change on the site, newest first, including offers that have ended. */
export async function getChanges(): Promise<FeedEntry[]> {
  const all = await Promise.all(
    CATEGORIES.map(async (category) =>
      (await getCollection(category)).flatMap(({ id, data }) => {
        const offer = data as Offer;
        const name = `${offer.provider} ${offer.name}`;
        return changesTo(category, id, offer).map((entry) => ({ ...entry, category, id, name, ended: offer.ended !== undefined }));
      }),
    ),
  );
  return all.flat().sort(newestFirst);
}

/** The menu links to the page once there is enough to read. */
export const MIN_CHANGES = 5;
