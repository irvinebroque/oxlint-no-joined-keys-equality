# oxlint-no-joined-keys-equality

An Oxlint JavaScript plugin that disallows equality comparisons on `Object.keys(...).join(...)` strings, where distinct property-name sets can silently join to the same string.

## The Problem

Joining an object's property names into a single delimiter-separated string is a **lossy** encoding—different sets of keys can produce the exact same string:

```js
// Delimiter collision:
Object.keys({ 'a,b': 1 }).sort().join(',');        // "a,b"
Object.keys({ a: 1, b: 2 }).sort().join(',');      // "a,b"

// Custom delimiter collision:
Object.keys({ 'a|b': 1, c: 2 }).sort().join('|');  // "a|b|c"
Object.keys({ a: 1, 'b|c': 2 }).sort().join('|');  // "a|b|c"

// Empty-key collision (even when no key contains the delimiter):
Object.keys({ '': 1 }).sort().join('|');           // ""
Object.keys({}).sort().join('|');                  // ""
```

In production, using joined key strings for shape or schema comparisons causes subtle, hard-to-diagnose bugs:

- **Skipped state and memoization updates**: Diffing `{ 'a,b': 1 }` against `{ a: 1, b: 2 }` (or `{ '': 1 }` against `{}`) treats different shapes as equal, leaving stale UI or cached results behind.
- **Validation and contract-drift bypasses**: Comparing incoming JSON payload keys against expected keys via `.join()` accepts malformed objects whose keys contain the delimiter.
- **Silent cache collisions**: Comparing key signatures across objects with user-supplied, HTTP-header, or i18n keys can alias distinct records to the same signature.

## Problematic Code

### Direct comparison of joined keys

```ts
export function hasSameShape(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  return Object.keys(a).sort().join() === Object.keys(b).sort().join();
}
```

### Aliased variables, `.toSorted()`, custom delimiters, and bracket access

The rule follows `const` aliases, optional `.sort()` / `.toSorted()` steps, TypeScript assertions, and computed `'join'`/`'keys'` property access across `==`, `===`, `!=`, and `!==`.

```ts
export function keysChanged(prev: object, next: object): boolean {
  const prevKeys = Object.keys(prev);
  const prevSignature = prevKeys.toSorted().join('|');
  return prevSignature !== Object.keys(next).toSorted().join('|');
}
```

## Safe Alternatives

### Compare key count and own membership with `Object.hasOwn()`

This is exact for every possible property name (including keys containing commas, pipes, newlines, or empty strings) and avoids sorting:

```ts
export function hasSameKeys(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) {
    return false;
  }
  return keysA.every((key) => Object.hasOwn(b, key));
}
```

### Compare key arrays element by element

When property order matters, compare array lengths and individual elements directly:

```ts
export function hasSameKeyOrder(a: object, b: object): boolean {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  return keysA.length === keysB.length && keysA.every((key, i) => key === keysB[i]);
}
```

## Usage

Install the plugin alongside Oxlint:

```bash
npm install --save-dev oxlint oxlint-no-joined-keys-equality
```

Add it to `.oxlintrc.json`:

```json
{
  "jsPlugins": ["oxlint-no-joined-keys-equality"],
  "rules": {
    "oxlint-no-joined-keys-equality/no-joined-keys-equality": "error"
  }
}
```

You can also import the rule directly to compose it into a custom Oxlint plugin:

```js
import { rule as noJoinedKeysEquality } from 'oxlint-no-joined-keys-equality';

export default {
  meta: { name: 'my-plugin' },
  rules: {
    'no-joined-keys-equality': noJoinedKeysEquality,
  },
};
```

## Development

```bash
npm install
npm test
```

## License

MIT © Brendan Irvine-Broque — see [LICENSE](LICENSE).
