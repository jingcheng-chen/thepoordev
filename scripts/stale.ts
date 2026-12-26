/** Lists offers not checked for a while, oldest first. Usage: npm run stale [days] */
import { appendFileSync, globSync, readFileSync } from 'node:fs';
import { parse } from 'yaml';

const limit = Number(process.argv[2] ?? 90);
const age = (date: string) => Math.floor((Date.now() - Date.parse(date)) / 86_400_000);

const old = globSync('data/*/*.yaml', { exclude: ['data/stacks/*'] })
  .map((file) => ({ file, offer: parse(readFileSync(file, 'utf8')) as { verified: string; ended?: string } }))
  .filter(({ offer }) => !offer.ended)
  .map(({ file, offer }) => ({ file, days: age(offer.verified) }))
  .filter(({ days }) => days > limit)
  .sort((a, b) => b.days - a.days);

const lines = old.map(({ file, days }) => `- ${file}: checked ${days} days ago`);
const fxAge = age((parse(readFileSync('data/fx.yaml', 'utf8')) as { date: string }).date);
if (fxAge > 45) lines.push(`- data/fx.yaml: exchange rates are ${fxAge} days old`);

const report = lines.length ? `### Needs checking again\n\n${lines.join('\n')}\n\n` : '';
console.log(report || `✓ Everything was checked in the last ${limit} days.`);
if (process.env.REPORT_FILE) appendFileSync(process.env.REPORT_FILE, report);
