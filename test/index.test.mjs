import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import plugin, { rule } from '../src/index.mjs';

const root = resolve(import.meta.dirname, '..');
const pluginPath = join(root, 'src/index.mjs');
const oxlintBin =
  process.env.OXLINT_BIN ??
  (existsSync(join(root, 'node_modules/.bin/oxlint'))
    ? join(root, 'node_modules/.bin/oxlint')
    : 'oxlint');

function lint(t, code, filename = 'case.ts') {
  const dir = mkdtempSync(join(tmpdir(), 'oxlint-no-joined-keys-equality-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const configPath = join(dir, '.oxlintrc.json');
  const filePath = join(dir, filename);
  writeFileSync(
    configPath,
    JSON.stringify({
      categories: { correctness: 'off' },
      jsPlugins: [pluginPath],
      rules: {
        'oxlint-no-joined-keys-equality/no-joined-keys-equality': 'error',
      },
    }),
  );
  writeFileSync(filePath, code);
  const result = spawnSync(oxlintBin, ['-c', configPath, '-f', 'json', filePath], {
    cwd: dir,
    encoding: 'utf8',
  });
  assert.ifError(result.error);
  assert.ok(result.status === 0 || result.status === 1, result.stderr || result.stdout);
  return JSON.parse(result.stdout).diagnostics;
}

test('exports plugin metadata and standalone rule', () => {
  assert.equal(plugin.meta.name, 'oxlint-no-joined-keys-equality');
  assert.equal(plugin.rules['no-joined-keys-equality'], rule);
});

test('flags comparing Object.keys().sort().join() strings for equality or inequality', (t) => {
  const diagnostics = lint(
    t,
    `export function diff(a: Record<string, unknown>, b: Record<string, unknown>) {
      return Object.keys(a).sort().join() !== Object.keys(b).sort().join();
    }`,
  );
  assert.equal(diagnostics.length, 1);
  assert.equal(diagnostics[0].code, 'oxlint-no-joined-keys-equality(no-joined-keys-equality)');
  assert.match(diagnostics[0].message, /Different property names can join to the same string/u);
});

test('flags comparisons through const aliases, toSorted(), and bracket notation', (t) => {
  const diagnostics = lint(
    t,
    `export function same(a: object, b: object) {
      const list = Object.keys(a);
      const text = list.toSorted().join('|');
      return text === Object.keys(b)['join']('|');
    }`,
  );
  assert.equal(diagnostics.length, 1);
  assert.equal(diagnostics[0].code, 'oxlint-no-joined-keys-equality(no-joined-keys-equality)');
});

test('flags loose equality, TypeScript assertions, and escaped method names', (t) => {
  const diagnostics = lint(
    t,
    String.raw`export function checks(a: object, b: object) {
      const first = (Object.keys(a).join(',') as string) == Object.keys(b).join(',');
      const second = Object.keys(a).jo\u0069n() != Object['keys'](b).join();
      return first || second;
    }`,
  );
  assert.equal(diagnostics.length, 2);
});

test('allows shadowed Object bindings', (t) => {
  const diagnostics = lint(
    t,
    'export function test(Object: any, a: any, b: any) { return Object.keys(a).join() === Object.keys(b).join(); }',
  );
  assert.deepEqual(diagnostics, []);
});

test('allows formatting joined keys, comparing key lengths, and element-by-element checks', (t) => {
  const diagnostics = lint(
    t,
    `export function sameKeys(a: Record<string, unknown>, b: Record<string, unknown>) {
      const keysA = Object.keys(a);
      const keysB = Object.keys(b);
      if (keysA.length !== keysB.length) return false;
      return keysA.every((key) => Object.hasOwn(b, key));
    }
    export function debug(a: object, b: object, format: (s: string) => void) {
      format(Object.keys(a).join(', '));
      return Object.keys(a).length === Object.keys(b).length;
    }`,
  );
  assert.deepEqual(diagnostics, []);
});

test('allows joining arrays that do not originate from Object.keys', (t) => {
  const diagnostics = lint(
    t,
    'export function sameTags(a: string[], b: string[]) { return a.toSorted().join(",") === b.toSorted().join(","); }',
  );
  assert.deepEqual(diagnostics, []);
});
