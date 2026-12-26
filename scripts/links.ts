/**
 * Checks that every link in data/ still works. Usage: npm run links [file ...]
 * Fails only on clear evidence that a page is gone (404, 410 or a dead domain).
 * Many providers block automated requests, so other errors are printed as warnings.
 */
import { appendFileSync, globSync, readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { isAffiliateUrl } from '../src/lib/schema.ts';

const args = process.argv.slice(2).filter((f) => f.startsWith('data/') && f.endsWith('.yaml') && f.split('/').length === 3 && !f.startsWith('data/stacks/'));
const files = process.argv.length > 2 ? args : globSync('data/*/*.yaml', { exclude: ['data/stacks/*'] });

const usedIn = new Map<string, string[]>();
for (const file of files) {
  const offer = parse(readFileSync(file, 'utf8')) as { url: string; sources: string[]; ended?: string };
  if (offer.ended) continue;
  for (const url of new Set([offer.url, ...offer.sources])) usedIn.set(url, [...(usedIn.get(url) ?? []), file]);
}

type Result = 'ok' | { broken: boolean; reason: string };

async function check(url: string): Promise<Result> {
  let last: Result = 'ok';
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(20_000),
        headers: { 'user-agent': 'Mozilla/5.0 (compatible; link-check)', accept: 'text/html,*/*' },
      });
      await response.body?.cancel();
      if (response.ok) {
        return isAffiliateUrl(response.url) ? { broken: true, reason: `redirects to an affiliate link: ${response.url}` } : 'ok';
      }
      last = { broken: response.status === 404 || response.status === 410, reason: `HTTP ${response.status}` };
    } catch (error) {
      const cause = (error as { cause?: { code?: string } }).cause?.code ?? (error as Error).name;
      last = { broken: cause === 'ENOTFOUND', reason: cause };
    }
  }
  return last;
}

const queue = [...usedIn.keys()];
const broken: string[] = [];
const unsure: string[] = [];
await Promise.all(
  Array.from({ length: 8 }, async () => {
    for (let url = queue.shift(); url; url = queue.shift()) {
      const result = await check(url);
      if (result !== 'ok') (result.broken ? broken : unsure).push(`${url} (${result.reason}) in ${usedIn.get(url)!.join(', ')}`);
    }
  }),
);

const list = (title: string, lines: string[]) => (lines.length ? `### ${title}\n\n${lines.sort().map((l) => `- ${l}`).join('\n')}\n\n` : '');
const report = list('Broken links', broken) + list('Could not check, look by hand', unsure);
console.log(report || `✓ ${usedIn.size} link(s) work.`);
if (process.env.REPORT_FILE) appendFileSync(process.env.REPORT_FILE, report);
if (broken.length) process.exitCode = 1;
