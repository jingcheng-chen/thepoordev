# Hosting on Cloudflare

The site is static files on Cloudflare Workers, set up in [`wrangler.jsonc`](../wrangler.jsonc). Cloudflare builds it from GitHub, so no keys are stored in this repository. Requests for static files are free.

## 1. Put the domain on Cloudflare

Skip this if thepoor.dev is already in your Cloudflare account and shows as Active.

1. In the [Cloudflare dashboard](https://dash.cloudflare.com), add `thepoor.dev` as a site and choose the Free plan.
2. Cloudflare shows two nameservers. At the registrar where you bought the domain, replace the current nameservers with those two.
3. Wait until the domain shows as Active.

## 2. Connect the repository

1. Go to **Workers & Pages**, then **Create application**, and choose **GitHub**.
2. Allow access to `jingcheng-chen/thepoordev` and select it.
3. Use these settings:

   | Setting | Value |
   |---|---|
   | Worker name | `thepoordev` (must match `wrangler.jsonc`, or the build fails) |
   | Production branch | `main` |
   | Build command | `npm run build` |
   | Deploy command | `npx wrangler deploy` |

4. Select **Save and Deploy**, then open the `workers.dev` address it gives you and check the site.

From now on every merge to `main` goes live.

## 3. Attach the domain

1. Open the `thepoordev` Worker, then **Settings** > **Domains & Routes** > **Add** > **Custom Domain**.
2. Enter `thepoor.dev` and select **Add Custom Domain**. If it refuses, delete any old `CNAME` record for `thepoor.dev` under the domain's DNS settings first.
3. Open https://thepoor.dev.
4. In the same place, turn off the `workers.dev` address so search engines see one copy.

## 4. Tell Google

Add `thepoor.dev` in [Google Search Console](https://search.google.com/search-console) and submit `https://thepoor.dev/sitemap-index.xml`.
