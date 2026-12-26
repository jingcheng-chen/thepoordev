/**
 * Checks that every changed price, free tier, upgrade or spec has a new `history` entry.
 * Compares the working files with the point where this branch left <base>. Usage: npm run changes -- <base>
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';

const base = process.argv[2];
if (!base) {
  console.error('Usage: npm run changes -- <branch or commit to compare with, such as main>');
  process.exit(2);
}
const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8' });

type Data = Record<string, unknown>;
const WATCHED = ['price', 'free_tier', 'upgrade', 'specs'];
/** Leaving these out means "nothing to declare", not "unknown", so adding one is a change. */
const DECLARED = ['price.renewal', 'price.commitment_months'];

/** { price: { amount: 5 } } becomes price.amount = "5". Lists count as one value, in any order. */
function flatten(value: unknown, path: string, out = new Map<string, string>()) {
  if (Array.isArray(value)) out.set(path, JSON.stringify([...value].sort()));
  else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) flatten(v, `${path}.${k}`, out);
  else if (value !== undefined) out.set(path, JSON.stringify(value));
  return out;
}

const start = git('merge-base', base, 'HEAD').trim();
const fields = git('diff', '-z', '-M', '--name-status', start, '--', 'data/*/*.yaml', ':!data/stacks').split('\0');
const problems: string[] = [];
let checked = 0;

while (fields[0]) {
  const status = fields.shift()!;
  const from = fields.shift()!;
  const file = status.startsWith('R') ? fields.shift()! : from;
  if (status === 'A') continue;
  if (status === 'D') {
    console.warn(`! ${file} was deleted. If the offer existed and is gone, keep the file and set \`ended\` instead.`);
    continue;
  }
  checked++;
  const before = parse(git('show', `${start}:${from}`)) as Data;
  const after = parse(readFileSync(file, 'utf8')) as Data;

  const changed: string[] = [];
  for (const section of WATCHED) {
    const old = flatten(before[section], section);
    const now = flatten(after[section], section);
    for (const [path, value] of old) if (now.get(path) !== value) changed.push(`${path} (${value} to ${now.get(path) ?? 'nothing'})`);
    for (const path of DECLARED) if (now.has(path) && !old.has(path)) changed.push(`${path} (nothing to ${now.get(path)})`);
  }
  const known = new Set(((before.history ?? []) as unknown[]).map((entry) => JSON.stringify(entry)));
  const added = ((after.history ?? []) as unknown[]).some((entry) => !known.has(JSON.stringify(entry)));
  if (changed.length && !added) problems.push(`${file}: add a history entry for ${changed.join(', ')}`);
}

if (problems.length) {
  console.error(problems.map((p) => `✗ ${p}`).join('\n'));
  console.error('\nIf our file was wrong and the provider changed nothing, use kind: correction. See data/README.md.');
  process.exit(1);
}
console.log(`✓ Changes are written down in all ${checked} edited offer(s).`);
