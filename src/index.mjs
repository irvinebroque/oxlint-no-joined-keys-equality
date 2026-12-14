import { propertyName } from './ast.mjs';
import { globalName, origin, unwrap } from './value-origin.mjs';

function canBeJoin(expression) {
  const node = unwrap(expression);
  return (
    node.type === 'Identifier' ||
    (node.type === 'CallExpression' && propertyName(node.callee) === 'join')
  );
}

function joinedKeys(source, value) {
  const join = origin(source, value);
  if (join?.type !== 'CallExpression' || propertyName(join.callee) !== 'join') {
    return false;
  }
  let list = origin(source, join.callee.object);
  if (list?.type === 'CallExpression' && ['sort', 'toSorted'].includes(propertyName(list.callee))) {
    list = origin(source, list.callee.object);
  }
  if (list?.type !== 'CallExpression') {
    return false;
  }
  const keys = origin(source, list.callee);
  return (
    propertyName(keys) === 'keys' && globalName(source, origin(source, keys.object)) === 'Object'
  );
}

export const rule = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow equality comparisons on Object.keys(...).join(...) strings, where distinct property-name lists can join to the same string.',
    },
  },
  create({ sourceCode, report }) {
    // Escaped identifiers and bracket keys still go through the AST.
    const { text } = sourceCode;
    if (
      !(text.includes('join') && text.includes('keys') && text.includes('Object')) &&
      !/\\[ux]/u.test(text)
    ) {
      return {};
    }
    return {
      BinaryExpression(node) {
        if (
          ['==', '===', '!=', '!=='].includes(node.operator) &&
          canBeJoin(node.right) &&
          canBeJoin(node.left) &&
          joinedKeys(sourceCode, node.left) &&
          joinedKeys(sourceCode, node.right)
        ) {
          report({
            node,
            message:
              'Different property names can join to the same string. Compare key counts and own membership, or compare arrays element by element.',
          });
        }
      },
    };
  },
};

export default {
  meta: { name: 'oxlint-no-joined-keys-equality' },
  rules: {
    'no-joined-keys-equality': rule,
  },
};
