/** Preview images for shared links: the page title and up to three price labels, drawn when the site is built. */
import { readFileSync } from 'node:fs';
import satori from 'satori';
import sharp from 'sharp';

export interface Card {
  price: string;
  unit?: string;
  name: string;
}
export type Preview = {
  title: string;
  cards: Card[];
  note: string;
};

const font = (file: string) => readFileSync(`src/assets/og/${file}`);
// Archivo at the two settings used here. Satori cannot read variable fonts or WOFF2.
const fonts = [
  { name: 'Display', data: font('archivo-display.ttf') },
  { name: 'Text', data: font('archivo-text.ttf') },
];

type Style = Record<string, string | number>;
const box = (style: Style, ...children: unknown[]) => ({ type: 'div', props: { style: { display: 'flex', ...style }, children } });

export async function drawPreview({ title, cards, note }: Preview): Promise<Uint8Array<ArrayBuffer>> {
  const size = title.length > 44 ? 72 : title.length > 26 ? 88 : 108;
  const tree = box(
    { width: 1200, height: 630, boxSizing: 'border-box', flexDirection: 'column', justifyContent: 'space-between', padding: '44px 56px', background: '#ffd400', color: '#17160f', fontFamily: 'Text', fontSize: 26 },
    box({ justifyContent: 'space-between', alignItems: 'baseline' }, box({ fontFamily: 'Display', fontSize: 44 }, 'thepoor.dev'), box({}, note)),
    box({ fontFamily: 'Display', fontSize: size, lineHeight: 1 }, title),
    box(
      { gap: 20 },
      ...cards.map((card) =>
        box(
          { width: (1088 - 20 * (cards.length - 1)) / cards.length, boxSizing: 'border-box', flexDirection: 'column', background: '#fff', padding: '14px 22px 18px' },
          box(
            { alignItems: 'baseline', flexWrap: 'wrap', columnGap: 10 },
            box({ fontFamily: 'Display', fontSize: 72, lineHeight: 1.1 }, card.price),
            ...(card.unit ? [box({ fontSize: 20 }, card.unit)] : []),
          ),
          box({ fontSize: 26, lineHeight: 1.2 }, card.name.length > 60 ? `${card.name.slice(0, 59).trimEnd()}…` : card.name),
        ),
      ),
    ),
  );
  const svg = await satori(tree as unknown as Parameters<typeof satori>[0], { width: 1200, height: 630, fonts });
  return new Uint8Array(await sharp(Buffer.from(svg)).png({ palette: true, colours: 32 }).toBuffer());
}
