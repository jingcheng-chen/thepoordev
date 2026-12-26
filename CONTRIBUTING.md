# Contributing

You can help in three ways:

- **Fill in a form.** [Suggest an offer or report a wrong price](https://github.com/jingcheng-chen/thepoordev/issues/new/choose). No code needed.
- **Edit a file on GitHub.** Open the offer in [`data/`](data), press the pencil, and propose your change.
- **Open a pull request** with a new file.

## Add an offer

1. Copy a similar file in `data/<category>/` and name it `<provider>-<plan>.yaml`.
2. Fill it in from the provider's own pricing page. [data/README.md](data/README.md) explains every field.
3. Set `verified` to the day you checked it.
4. Open the pull request. A check tells you if something is missing or misspelled.

To check it on your computer first (Node 22.23.4 or newer):

```sh
npm ci
npm run validate
npm run dev        # http://localhost:4321
```

## Update an offer

- **The price or a limit changed:** edit the numbers and add a `history` entry with the old and new value.
- **Our file was wrong:** do the same with `kind: correction`.
- **The offer is gone:** set `ended` to the day it stopped. Keep the file.

`npm run changes -- main` tells you if an entry is missing.

## What gets accepted

- It is cheap or free compared with the alternatives, and an ordinary developer can sign up for it. The exception is `credits`: student offers and startup programs with open applications. Programs that need an investor or a referral do not count.
- Every number can be confirmed on an official page listed under `sources`. Reviews and comparison sites do not count.
- The catches are honest: renewal price, up-front payment, card required, sleeps when idle, hard limits.
- No affiliate, referral, coupon or tracking links.
- Never guess. Leave out a field you cannot confirm, and [say why](data/README.md#missing-values) if you know.
- Your own company's offer is welcome under the same rules. Say in the pull request that you work there.

A category or region page is published once it has at least 4 offers from 3 providers.

## Code changes

Run `npm run check` and `npm run build` before you open the pull request. For a larger change, open an issue first.

By contributing, you agree that code is licensed under [MIT](LICENSE) and data under [CC BY 4.0](data/LICENSE).
