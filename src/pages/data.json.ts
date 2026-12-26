import { getAll } from '../lib/categories';

export async function GET() {
  const all = await getAll();
  return Response.json({
    license: 'CC BY 4.0, credit thepoor.dev',
    offers: all.flatMap(({ category, items }) => items.map(({ id, offer }) => ({ category, id, ...offer }))),
  });
}
