/** Checks every file in data/ against the schema. Usage: npm run validate [file ...] */
import { globSync, readFileSync } from 'node:fs';
import { basename, dirname, relative, sep } from 'node:path';
import { parse } from 'yaml';
import { CATEGORIES, schemas, type Category } from '../src/lib/schema.ts';
import { COUNTRIES } from '../src/lib/countries.ts';

const args = process.argv.slice(2);
const files = (args.length ? args : globSync('data/**/*.{yaml,yml}'))
  .map((f) => relative('.', f).split(sep).join('/'))
  .filter((f) => dirname(f) !== 'data')
  .sort();

const problems: string[] = [];
const seen = new Map<string, string>();

for (const file of files) {
  const fail = (message: string) => problems.push(`${file}: ${message}`);
  const category = basename(dirname(file)) as Category;
  if (!/^data\/[^/]+\/[^/]+$/.test(file) || !CATEGORIES.includes(category)) {
    fail(`must be directly inside one of: ${CATEGORIES.map((c) => `data/${c}/`).join(', ')}`);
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
  const result = schemas[category].safeParse(raw);
  if (!result.success) {
    for (const issue of result.error.issues) fail(`${issue.path.join('.') || 'file'}: ${issue.message}`);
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

if (problems.length) {
  console.error(problems.map((p) => `✗ ${p}`).join('\n'));
  console.error(`\n${problems.length} problem(s). The format is explained in data/README.md.`);
  process.exit(1);
}
console.log(`✓ ${files.length} offer(s) are valid.`);
