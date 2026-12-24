/**
 * The rules that turn source code into a topic. They work on file texts handed to them, so they can
 * be tested with made-up code. `code-topic.ts` does the reading and writing.
 *
 * - **What counts as a line:** a line with code on it. Empty lines and lines with only a comment do not
 *   count. Every line of a string or template that runs over several lines does.
 * - **What is read:** `.ts` and `.css` files in `src/`. Test files and type declaration files are left out.
 * - **Cards:** folders and files, and inside a TypeScript file its exported functions, classes, types,
 *   interfaces and arrow functions. Other exported values, such as settings, get no card.
 * - **Order:** `main.ts` first, then by name. Inside a file, the order of the code.
 * - **Scores:** every file card is scored on `DIMENSIONS`, each count divided by the largest among the
 *   file cards. Length: lines of code in the file. Imports: source files it imports from. Used by:
 *   source files that import from it. Functions: functions, methods and arrows with a name, exported or
 *   not. Tests: test cases in the `.test.ts` file beside it.
 * - **Long lists:** at most `MAX_CARDS`. The longest are kept (`main.ts` always), and the card around
 *   them says how many are not shown. Their lines still count.
 * - **Links:** from a file to the files it imports. With more than the content format allows, the
 *   files it takes the most names from win, then the longer file, then the first by path. An import of a
 *   file with no card points to the folder around it, unless the importing file is in that folder too.
 */
import ts from 'typescript';

export const MAX_CARDS = 7;
/** The longest `source` a content file may have. */
const MAX_SOURCE = 60;

const lineLabel = ({ lines }: { lines: number }): string => `${lines} ${lines === 1 ? 'line' : 'lines'}`;

const ENTRY = 'src/main.ts';
const ROOT = 'src/';

/** What file cards are compared on, in the order of their scores. */
export const DIMENSIONS = ['Length', 'Imports', 'Used by', 'Functions', 'Tests'];
const COUNTED_BY = 'Counted from src/ by scripts/code-topic-rules.ts';

export type Kind = 'folder' | 'file' | 'function' | 'class' | 'type';

/** Something that can become a card. */
export interface Unit {
  kind: Kind;
  /** `src/view/` for a folder, `src/view/stage.ts` for a file, `src/view/stage.ts#Stage` inside one. */
  path: string;
  name: string;
  lines: number;
  doc: string;
  children: Unit[];
  /** The files this one imports from, with how many names it takes from each. */
  imports: Map<string, number>;
}

/** Hand-written text for one path. What is left out comes from the doc comment in the code. */
export interface Text {
  title?: string;
  summary?: string;
  detail?: string;
}

export interface Limits {
  title: number;
  label: number;
  summary: number;
  detail: number;
  links: number;
}

export interface TopicCard {
  key?: string;
  title: string;
  label: string;
  share: number;
  summary: string;
  detail: string;
  kind: 'folder' | 'file' | 'function';
  measures?: { name: string; value: number; label: string }[];
  source?: string;
  links?: string[];
  dimensions?: string[];
  dimensionsSource?: string;
  scores?: { values: number[]; from: 'measured' };
  children?: TopicCard[];
}

/** Source files by path from the repository root, such as `src/view/stage.ts`. */
export type Sources = Readonly<Record<string, string>>;

export const isSource = (path: string): boolean =>
  (path.endsWith('.ts') || path.endsWith('.css')) &&
  !['.test.ts', '.spec.ts', '.d.ts'].some((end) => path.endsWith(end));

const parse = (path: string, code: string): ts.SourceFile =>
  ts.createSourceFile(path, code, ts.ScriptTarget.Latest, true);

/** The numbers of the lines with code on them, in a TypeScript file or one part of it. */
function linesOf(file: ts.SourceFile, node: ts.Node, found = new Set<number>()): Set<number> {
  if (node.kind >= ts.SyntaxKind.FirstJSDocNode && node.kind <= ts.SyntaxKind.LastJSDocNode) return found;
  const children = node.getChildren(file);
  if (children.length > 0) {
    for (const child of children) linesOf(file, child, found);
  } else if (node.getEnd() > node.getStart(file)) {
    const at = (position: number): number => file.getLineAndCharacterOfPosition(position).line;
    for (let line = at(node.getStart(file)); line <= at(node.getEnd() - 1); line++) found.add(line);
  }
  return found;
}

/** The same count for CSS, whose comments look like those the TypeScript scanner knows. */
function cssLines(code: string): number {
  const file = parse('style.css', code);
  const scanner = ts.createScanner(ts.ScriptTarget.Latest, true, ts.LanguageVariant.Standard, code);
  const found = new Set<number>();
  while (scanner.scan() !== ts.SyntaxKind.EndOfFileToken) {
    found.add(file.getLineAndCharacterOfPosition(scanner.getTokenStart()).line);
  }
  return found.size;
}

export function countLines(path: string, code: string): number {
  if (path.endsWith('.css')) return cssLines(code);
  const file = parse(path, code);
  return linesOf(file, file).size;
}

function docOf(node: ts.Node): string {
  const doc = ts.getJSDocCommentsAndTags(node).find(ts.isJSDoc);
  return (ts.getTextOfJSDocComment(doc?.comment) ?? '').split('`').join('').split(/\s+/).join(' ').trim();
}

/** The name and kind of each thing a statement exports that can have a card. */
function exportsOf(node: ts.Statement): { name: string; kind: Kind }[] {
  const exported =
    ts.canHaveModifiers(node) && ts.getModifiers(node)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
  if (!exported) return [];
  if (ts.isFunctionDeclaration(node)) return node.name ? [{ name: node.name.text, kind: 'function' }] : [];
  if (ts.isClassDeclaration(node)) return node.name ? [{ name: node.name.text, kind: 'class' }] : [];
  if (ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) {
    return [{ name: node.name.text, kind: 'type' }];
  }
  if (!ts.isVariableStatement(node)) return [];
  return node.declarationList.declarations.flatMap(({ name, initializer }) =>
    initializer && (ts.isArrowFunction(initializer) || ts.isFunctionExpression(initializer))
      ? [{ name: name.getText(), kind: 'function' as const }]
      : [],
  );
}

/** Where an import leads, if it is one of the source files. */
function resolve(from: string, to: string, sources: Sources): string | undefined {
  if (!to.startsWith('.')) return undefined;
  const parts = from.split('/').slice(0, -1);
  for (const part of to.split('/')) {
    if (part === '..') parts.pop();
    else if (part !== '.') parts.push(part);
  }
  const path = parts.join('/');
  return [path, `${path}.ts`, `${path}/index.ts`].find((option) => option in sources && isSource(option));
}

function importsOf(path: string, file: ts.SourceFile, sources: Sources): Map<string, number> {
  const found = new Map<string, number>();
  for (const node of file.statements) {
    let from: ts.Expression | undefined;
    let names = 0;
    if (ts.isImportDeclaration(node)) {
      from = node.moduleSpecifier;
      const bindings = node.importClause?.namedBindings;
      if (node.importClause?.name) names++;
      if (bindings) names += ts.isNamedImports(bindings) ? bindings.elements.length : 1;
    } else if (ts.isExportDeclaration(node)) {
      from = node.moduleSpecifier;
      const { exportClause } = node;
      names = exportClause && ts.isNamedExports(exportClause) ? exportClause.elements.length : 1;
    }
    if (!from || !ts.isStringLiteral(from)) continue;
    const target = resolve(path, from.text, sources);
    if (target) found.set(target, (found.get(target) ?? 0) + names);
  }
  return found;
}

function readFile(path: string, sources: Sources): Unit {
  const code = sources[path] ?? '';
  const name = path.slice(path.lastIndexOf('/') + 1);
  const unit: Unit = { kind: 'file', path, name, lines: countLines(path, code), doc: '', children: [], imports: new Map() };
  if (path.endsWith('.css')) return unit;

  const file = parse(path, code);
  unit.imports = importsOf(path, file, sources);
  const byName = new Map<string, Unit>();
  for (const node of file.statements) {
    for (const found of exportsOf(node)) {
      const lines = linesOf(file, node).size;
      const earlier = byName.get(found.name);
      // Overloads, and a type beside a value of the same name, are one card.
      if (earlier) {
        earlier.lines += lines;
        earlier.doc ||= docOf(node);
      } else {
        const inner = { ...found, path: `${path}#${found.name}`, lines, doc: docOf(node) };
        byName.set(found.name, { ...inner, children: [], imports: new Map() });
      }
    }
  }
  unit.children = [...byName.values()];
  return unit;
}

const byName = (a: Unit, b: Unit): number =>
  Number(b.path === ENTRY) - Number(a.path === ENTRY) || (a.name < b.name ? -1 : 1);

function readFolder(path: string, sources: Sources): Unit {
  const inside = Object.keys(sources).filter((file) => file.startsWith(path) && isSource(file));
  const names = new Set(
    inside.map((file) => {
      const rest = file.slice(path.length);
      return rest.includes('/') ? rest.slice(0, rest.indexOf('/') + 1) : rest;
    }),
  );
  const children = [...names]
    .map((name) => (name.endsWith('/') ? readFolder(path + name, sources) : readFile(path + name, sources)))
    .sort(byName);
  const lines = children.reduce((sum, child) => sum + child.lines, 0);
  const name = path.split('/').at(-2) ?? path;
  return { kind: 'folder', path, name, lines, doc: '', children, imports: new Map() };
}

/** Everything in `src/` as a tree, before any list is shortened. */
export const readTree = (sources: Sources): Unit => readFolder(ROOT, sources);

/** The cards that fit in a list, in the order they were in. */
export function pick(units: readonly Unit[]): Unit[] {
  if (units.length <= MAX_CARDS) return [...units];
  const rank = (unit: Unit): number => (unit.path === ENTRY ? Infinity : unit.lines);
  const kept = new Set([...units].sort((a, b) => rank(b) - rank(a)).slice(0, MAX_CARDS));
  return units.filter((unit) => kept.has(unit));
}

function countFunctions(path: string, code: string): number {
  if (!path.endsWith('.ts')) return 0;
  let count = 0;
  const visit = (node: ts.Node): void => {
    const declared = (ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node)) && node.body;
    const named =
      (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) &&
      (ts.isVariableDeclaration(node.parent) || ts.isPropertyDeclaration(node.parent));
    if (declared || named) count++;
    ts.forEachChild(node, visit);
  };
  visit(parse(path, code));
  return count;
}

/** The `it` and `test` calls in a test file, with `.each` counted once. */
function countTests(path: string, code: string): number {
  let count = 0;
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && /^(it|test)(\.each\([\s\S]*\))?$/.test(node.expression.getText())) count++;
    ts.forEachChild(node, visit);
  };
  visit(parse(path, code));
  return count;
}

/** The scores of the file cards, by path. */
function scoresOf(tree: Unit, shown: ReadonlyMap<string, Unit>, sources: Sources): Map<string, number[]> {
  const usedBy = new Map<string, number>();
  const walk = (unit: Unit): void => {
    for (const to of unit.imports.keys()) usedBy.set(to, (usedBy.get(to) ?? 0) + 1);
    unit.children.forEach(walk);
  };
  walk(tree);
  const counts = [...shown.values()]
    .filter((unit) => unit.kind === 'file')
    .map(({ path, lines, imports }) => {
      const test = path.replace(/\.ts$/, '.test.ts');
      const tests = test === path ? 0 : countTests(test, sources[test] ?? '');
      const own = [lines, imports.size, usedBy.get(path) ?? 0, countFunctions(path, sources[path] ?? ''), tests];
      return [path, own] as const;
    });
  const most = DIMENSIONS.map((_, index) => Math.max(1, ...counts.map(([, own]) => own[index] ?? 0)));
  return new Map(
    counts.map(([path, own]) => [path, own.map((count, index) => Math.round((count / (most[index] ?? 1)) * 1000) / 1000)]),
  );
}

/** First sentence and the rest. */
function sentences(doc: string): [string, string] {
  const end = doc.indexOf('. ');
  return end < 0 ? [doc, ''] : [doc.slice(0, end + 1), doc.slice(end + 2)];
}

/** Builds the topic. Throws one error that lists everything wrong with the texts. */
export function buildTopic(sources: Sources, texts: Readonly<Record<string, Text>>, limits: Limits): TopicCard {
  const tree = readTree(sources);
  const problems: string[] = [];

  const known = new Set<string>();
  const shown = new Map<string, Unit>();
  const walk = (unit: Unit, visible: boolean): void => {
    known.add(unit.path);
    if (visible) shown.set(unit.path, unit);
    const kept = new Set(pick(unit.children));
    for (const child of unit.children) walk(child, visible && kept.has(child));
  };
  walk(tree, true);

  const targetOf = (from: string, to: string): string | undefined => {
    if (shown.has(to)) return to;
    let folder = to;
    do folder = folder.slice(0, folder.lastIndexOf('/', folder.length - 2) + 1);
    while (folder !== ROOT && !shown.has(folder));
    return from.startsWith(folder) ? undefined : folder;
  };

  const links = new Map<string, string[]>();
  for (const unit of shown.values()) {
    const ranked = [...unit.imports].sort(
      ([a, x], [b, y]) => y - x || (shown.get(b)?.lines ?? 0) - (shown.get(a)?.lines ?? 0) || (a < b ? -1 : 1),
    );
    const targets = new Set(ranked.flatMap(([to]) => targetOf(unit.path, to) ?? []));
    if (targets.size > 0) links.set(unit.path, [...targets].slice(0, limits.links));
  }
  const linked = new Set([...links.values()].flat());
  const scores = scoresOf(tree, shown, sources);

  // Two files can share a name. Those also show their folder, so a link says which one it means.
  const count = new Map<string, number>();
  for (const { kind, name } of shown.values()) if (kind === 'file') count.set(name, (count.get(name) ?? 0) + 1);
  const titleOf = ({ kind, name, path }: Unit): string => {
    if (kind === 'function') return `${name}()`;
    if (kind === 'file' && (count.get(name) ?? 0) > 1) return path.split('/').slice(-2).join('/');
    return name;
  };

  const toCard = (unit: Unit, around?: Unit): TopicCard => {
    const text = texts[unit.path] ?? {};
    const [first, rest] = sentences(unit.doc);
    const kept = pick(unit.children);
    const hidden = unit.children.length - kept.length;
    const note = hidden === 0 ? '' : ` ${hidden} smaller ${hidden === 1 ? 'one is' : 'ones are'} not shown.`;
    const title = text.title ?? titleOf(unit);
    const summary = text.summary ?? first;
    const detail = text.detail ?? rest;
    const label = lineLabel(unit);

    for (const [field, value] of Object.entries({ title, label, summary, detail })) {
      const max = limits[field as keyof Limits] - (field === 'detail' ? note.length : 0);
      if (value === '') problems.push(`${unit.path}: has no ${field}`);
      else if (value.length > max) {
        problems.push(`${unit.path}: ${field} has ${value.length} characters, and there is room for ${max}`);
      }
    }
    return {
      ...(linked.has(unit.path) ? { key: unit.path } : {}),
      title,
      label,
      share: Math.round((unit.lines / (tree.lines || 1)) * 1000) / 1000,
      summary,
      detail: detail + note,
      kind: unit.kind === 'folder' || unit.kind === 'file' ? unit.kind : 'function',
      ...(!around && scores.size > 0 ? { dimensions: DIMENSIONS, dimensionsSource: COUNTED_BY } : {}),
      ...(scores.has(unit.path) ? { scores: { values: scores.get(unit.path) ?? [], from: 'measured' as const } } : {}),
      ...(kept.length === 0 ? innermost(unit, around, label, problems) : {}),
      ...(links.has(unit.path) ? { links: links.get(unit.path) } : {}),
      ...(kept.length > 0 ? { children: kept.map((child) => toCard(child, unit)) } : {}),
    };
  };
  const topic = toCard(tree);

  for (const path of Object.keys(texts)) {
    if (!known.has(path)) problems.push(`${path}: has a description, but is not in the code any more`);
  }
  if (problems.length > 0) {
    const missing = problems
      .filter((problem) => problem.endsWith(': has no summary') || problem.endsWith(': has no detail'))
      .map((problem) => problem.slice(0, problem.lastIndexOf(': ')));
    const stubs = [...new Set(missing)].map((path) => `  "${path}": { "summary": "", "detail": "" },`);
    const help = stubs.length === 0 ? '' : `\n\nAdd to scripts/code-topic-text.json and fill in:\n${stubs.join('\n')}`;
    throw new Error(`The descriptions do not match the code:\n- ${problems.join('\n- ')}${help}`);
  }
  return topic;
}

/** What only a card without inner cards shows: how much of its file or folder it is, and where to find it. */
function innermost(unit: Unit, around: Unit | undefined, label: string, problems: string[]): Partial<TopicCard> {
  const source = unit.path.replace(/#.*/, '');
  if (source.length > MAX_SOURCE) problems.push(`${source}: the path is longer than ${MAX_SOURCE} characters`);
  if (!around || around.lines === 0) return { source };
  const value = Math.round((unit.lines / around.lines) * 1000) / 1000;
  const whole = around.kind === 'file' ? 'The whole file' : 'The whole folder';
  return { source, measures: [{ name: 'This part', value, label }, { name: whole, value: 1, label: lineLabel(around) }] };
}

/** Reads the limits of the content format from the code that enforces them, so they are written once. */
export function readLimits(sources: Sources): Limits {
  const found: Record<string, number> = {};
  const visit = (node: ts.Node): void => {
    if (ts.isVariableDeclaration(node) && node.initializer) {
      const name = node.name.getText();
      const value = node.initializer;
      if (name === 'MAX_LINKS' && ts.isNumericLiteral(value)) found.links = Number(value.text);
      if (name === 'MAX_LENGTH' && ts.isObjectLiteralExpression(value)) {
        for (const property of value.properties) {
          if (ts.isPropertyAssignment(property) && ts.isNumericLiteral(property.initializer)) {
            found[property.name.getText()] = Number(property.initializer.text);
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  for (const [path, code] of Object.entries(sources)) {
    if (path.endsWith('.ts') && isSource(path)) visit(parse(path, code));
  }
  const { title, label, summary, detail, links } = found;
  if (!title || !label || !summary || !detail || !links) {
    throw new Error('Cannot find MAX_LENGTH and MAX_LINKS in src/. Were they renamed?');
  }
  return { title, label, summary, detail, links };
}
