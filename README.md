# thepoor.dev

Cheap and free services for developers, compared by real price: VPS by region, AI tokens and subscriptions, hosting, databases, object storage, auth, email and domains.

- Every price comes from the provider's own page, with a link and the date it was checked.
- Every offer lists its catches.
- No affiliate links.

**Found something cheaper, or a wrong price?** See [CONTRIBUTING.md](CONTRIBUTING.md) or [fill in the form](https://github.com/jingcheng-chen/thepoordev/issues/new/choose).

## How it works

Each offer is one YAML file in [`data/`](data). [Astro](https://astro.build) turns them into static pages, including one for each region, runtime, database engine or domain ending with enough offers to compare.

| Command | What it does |
|---|---|
| `npm run dev` | Run the site at http://localhost:4321 |
| `npm run validate` | Check the data files |
| `npm run check` | Check the data and the types |
| `npm run build` | Build the site into `dist/` |
| `npm run changes -- main` | Check that changed prices and limits are written down in `history` |
| `npm run links` | Test every link in the data |
| `npm run stale` | List offers not checked for 90 days |

The whole dataset is also at `/data.json`, and price changes have an RSS feed at `/changes/rss.xml`.

| Path | Contents |
|---|---|
| `data/` | The offers, the stacks and comparisons built from them, and the exchange rates used for sorting |
| `src/lib/schema.ts` | The data format, used by the site and the checks |
| `src/lib/categories.ts` | How each category is titled, compared and filtered |
| `src/lib/controls.ts`, `src/scripts/filters.ts` | The sort and filter controls, and how they work in the browser |
| `docs/deploy.md` | Hosting on Cloudflare |
| `docs/plan.md` | What is being built next |

## License

Code: [MIT](LICENSE). Data: [CC BY 4.0](data/LICENSE), credit "thepoor.dev" with a link.
