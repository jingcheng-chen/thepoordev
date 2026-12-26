/** Checks every file in data/ against the schema. Usage: npm run validate [file ...] */
import { existsSync, globSync, readFileSync } from 'node:fs';
import { basename, dirname, relative, sep } from 'node:path';
import { parse } from 'yaml';
import { CATEGORIES, schemas, stackSchema, type Category, type Offer } from '../src/lib/schema.ts';
import { COUNTRIES } from '../src/lib/countries.ts';
import { comparisonProblems, readComparisons } from '../src/lib/comparisons.ts';
import { stackProblems } from '../src/lib/stacks.ts';

/** Reads an offer that a stack refers to, whether or not it is being checked itself. */
function findOffer(ref: string): Offer | undefined {
  const file = `data/${ref}.yaml`;
  const category = ref.split('/')[0] as Category;
  if (!CATEGORIES.includes(category) || !existsSync(file)) return undefined;
  return schemas[category].safeParse(parse(readFileSync(file, 'utf8'))).data;
}

const args = process.argv.slice(2);
const files = (args.length ? args : globSync('data/**/*.{yaml,yml}'))
  .map((f) => relative('.', f).split(sep).join('/'))
  .filter((f) => dirname(f) !== 'data')
  .sort();

const problems: string[] = [];
const seen = new Map<string, string>();

for (const file of files) {
  const fail = (message: string) => problems.push(`${file}: ${message}`);
  const folder = basename(dirname(file));
  const category = folder as Category;
  if (!/^data\/[^/]+\/[^/]+$/.test(file) || !(folder === 'stacks' || CATEGORIES.includes(category))) {
    fail(`must be directly inside one of: ${[...CATEGORIES, 'stacks'].map((c) => `data/${c}/`).join(', ')}`);
    continue;
  }
  if (!/^[a-z0-9]+(-[a-z0-9]+)*\.yaml$/.test(basename(file))) {
    fail('file name must be lowercase words joined by hyphens, ending in .yaml, such as hetzner-cx23.yaml');
  }
  let raw: unknown;
  try {
    raw = parse(readFileSync(file, 'utf8'));
  } catch (error) {
    fail(`is not valid YAML. ${(error as Error).message}`);
    continue;
  }
  const result = folder === 'stacks' ? stackSchema.safeParse(raw) : schemas[category].safeParse(raw);
  if (!result.success) {
    for (const issue of result.error.issues) fail(`${issue.path.join('.') || 'file'}: ${issue.message}`);
    continue;
  }
  if ('parts' in result.data) {
    stackProblems(result.data, findOffer).forEach(fail);
    continue;
  }
  const offer = result.data;
  if ('locations' in offer) {
    for (const { country } of offer.locations ?? []) {
      if (!COUNTRIES[country]) fail(`locations: ${country} is not in src/lib/countries.ts; add it there in the same PR`);
    }
  }
  const key = `${category}/${offer.provider}/${offer.name}`.toLowerCase();
  if (seen.has(key)) fail(`duplicates ${seen.get(key)} (same provider and name)`);
  seen.set(key, file);
}

const comparisons = readComparisons();
const pairProblems = comparisons.success
  ? comparisonProblems(comparisons.data, findOffer)
  : comparisons.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
problems.push(...pairProblems.map((p) => `data/comparisons.yaml: ${p}`));

if (problems.length) {
  console.error(problems.map((p) => `✗ ${p}`).join('\n'));
  console.error(`\n${problems.length} problem(s). The format is explained in data/README.md.`);
  process.exit(1);
}
console.log(`✓ ${files.length} file(s) are valid.`);
