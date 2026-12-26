# thepoor.dev

**Cheap and free services for developers, compared by real price, with the catches.** → [thepoor.dev](https://thepoor.dev)

[![The VPS page, with prices, specs and catches](docs/screenshot.png)](https://thepoor.dev/vps/)

- **Compare:** [VPS by region](https://thepoor.dev/vps/), [hosting](https://thepoor.dev/hosting/), [databases](https://thepoor.dev/databases/), [object storage](https://thepoor.dev/storage/), [auth](https://thepoor.dev/auth/), [email](https://thepoor.dev/email/), [AI tokens](https://thepoor.dev/ai-api/), [AI subscriptions](https://thepoor.dev/ai-subscriptions/), [CI minutes](https://thepoor.dev/ci/), [monitoring](https://thepoor.dev/monitoring/), [credits](https://thepoor.dev/credits/) and [domains](https://thepoor.dev/domains/).
- **Combine:** [stacks](https://thepoor.dev/stacks/) that work together, with the total cost and the first limit you will hit, such as [a SaaS for $0 plus a domain](https://thepoor.dev/stacks/saas-for-free/).
- **Choose:** [head-to-head pages](https://thepoor.dev/compare/) for offers people weigh against each other.

Every offer links the provider's own pages, shows the day it was checked and lists its catches, such as a higher renewal price or an app that sleeps. There are no affiliate links.

## Help keep it right

Prices change all the time. If you find a wrong one, or something cheaper:

- [Fill in a short form](https://github.com/jingcheng-chen/thepoordev/issues/new/choose). You do not need to know any code.
- Or edit one small file in [`data/`](data). [CONTRIBUTING.md](CONTRIBUTING.md) explains how.

New here? Start with a [good first issue](https://github.com/jingcheng-chen/thepoordev/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22).

## How prices are checked

Claude, an AI model, reads the providers' own pages, sometimes from a saved copy that is a few days old, and does most of the work on this repository. It can misread a page, so every offer links its sources. A tenth of the offers is due for a re-check every week, and a check on each pull request requires a written note when a price or limit changes.

## Run it yourself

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

## Use the data

The whole dataset is at [thepoor.dev/data.json](https://thepoor.dev/data.json), and price changes have an [RSS feed](https://thepoor.dev/changes/rss.xml).

## Where things are

| Path | Contents |
|---|---|
| `data/` | The offers, the stacks and comparisons built from them, and the exchange rates used for sorting |
| `src/lib/schema.ts` | The data format, used by the site and the checks |
| `src/lib/categories.ts` | How each category is titled, compared and filtered |
| `src/lib/controls.ts`, `src/scripts/filters.ts` | The sort and filter controls, and how they work in the browser |
| `src/lib/og.ts` | Preview images for shared links |
| `docs/deploy.md` | Hosting on Cloudflare |
| `docs/plan.md` | What is being built next |

## License

Code: [MIT](LICENSE). Data: [CC BY 4.0](data/LICENSE), credit "thepoor.dev" with a link.
