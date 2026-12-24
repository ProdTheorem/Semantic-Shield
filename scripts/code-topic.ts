/**
 * Writes content/this-engine.json from the code in src/. The rules are in code-topic-rules.ts.
 *
 *   npm run code-topic             write the file
 *   npm run code-topic -- --check  only say whether the file is out of date
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildTopic, readLimits, type Text } from './code-topic-rules.ts';

const repo = fileURLToPath(new URL('..', import.meta.url));
const TARGET = 'content/this-engine.json';

const read = (path: string): string => readFileSync(join(repo, path), 'utf8');
const sources = Object.fromEntries(
  readdirSync(join(repo, 'src'), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(repo, join(entry.parentPath, entry.name)).split('\\').join('/'))
    // Test files too: they get no card, but their test cases are counted.
    .filter((path) => path.endsWith('.ts') || path.endsWith('.css'))
    .sort()
    .map((path) => [path, read(path)]),
);

try {
  const texts = JSON.parse(read('scripts/code-topic-text.json')) as Record<string, Text>;
  const made = `${JSON.stringify(buildTopic(sources, texts, readLimits(sources)), null, 2)}\n`;
  if (!process.argv.includes('--check')) {
    writeFileSync(join(repo, TARGET), made);
    console.log(`Wrote ${TARGET}`);
  } else if (existsSync(join(repo, TARGET)) && read(TARGET) === made) {
    console.log(`${TARGET} is up to date`);
  } else {
    console.error(`${TARGET} is out of date. Run: npm run code-topic`);
    process.exitCode = 1;
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
