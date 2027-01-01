// Rules of our own for oxlint: see `jsPlugins` in .oxlintrc.json.

/** What belongs to the test that is running. With several at once Vitest does not know which one that is. */
const OF_THE_TEST = new Set(['expect', 'onTestFinished', 'onTestFailed']);

/**
 * The global `expect` is that of the last test that started, and of none once that one ends: then `expect.poll` fails in
 * those that go on. Which one ends first depends on the machine, so it is seen in CI, now and then, and not here.
 */
const ownExpect = {
  /** @param {any} context What oxlint gives to a rule, which has no types. */
  create(context) {
    const { sourceCode } = context;
    /** @param {any} node @returns {any} */
    const variableOf = (node) => {
      for (let scope = sourceCode.getScope(node); scope; scope = scope.upper)
        if (scope.set.has(node.name)) return scope.set.get(node.name);
      return null;
    };
    /** Whether it starts tests that run at once: `it.concurrent`, `it.concurrent.each(...)` or a name given to one of them.
     * @param {any} node @returns {boolean} */
    const isConcurrent = (node) => {
      if (node.type === 'MemberExpression') return node.property.name === 'concurrent' || isConcurrent(node.object);
      if (node.type === 'CallExpression') return isConcurrent(node.callee);
      if (node.type === 'TaggedTemplateExpression') return isConcurrent(node.tag);
      if (node.type === 'ConditionalExpression') return isConcurrent(node.consequent) || isConcurrent(node.alternate);
      if (node.type !== 'Identifier') return false;
      const init = variableOf(node)?.defs[0]?.node.init;
      return Boolean(init) && isConcurrent(init);
    };
    /** @param {any} arg */
    const asksForIt = (arg) =>
      arg.type === 'ObjectExpression' &&
      arg.properties.some((/** @type {any} */ one) => one.key?.name === 'concurrent' && one.value.value === true);
    /** Whether a test that runs beside others gets there, by itself or through the functions that it calls.
     * @param {any} from @param {Set<any>} seen @returns {boolean} */
    const isReached = (from, seen) => {
      for (let node = from, up = from.parent; up; node = up, up = up.parent) {
        if (
          up.type === 'CallExpression' &&
          up.callee !== node &&
          (isConcurrent(up.callee) || up.arguments.some(asksForIt))
        )
          return true;
        const named =
          up.type === 'FunctionDeclaration' || (up.type === 'VariableDeclarator' && up.init === node) ? up.id : null;
        if (named?.type !== 'Identifier') continue;
        const variable = variableOf(named);
        if (!variable || seen.has(variable)) continue;
        seen.add(variable);
        for (const { identifier } of variable.references)
          if (identifier !== named && isReached(identifier, seen)) return true;
      }
      return false;
    };
    return {
      /** @param {any} node */
      ImportDeclaration(node) {
        if (node.source.value !== 'vitest') return;
        for (const one of node.specifiers) {
          if (one.type !== 'ImportSpecifier' || !OF_THE_TEST.has(one.imported.name)) continue;
          for (const { identifier } of sourceCode.getDeclaredVariables(one)[0].references)
            if (isReached(identifier, new Set()))
              context.report({
                node: identifier,
                message: `Of several tests at once, the global \`${one.imported.name}\` belongs to any of them: take the one that each test receives, \`async ({ ${one.imported.name} }) =>\`, and give it to what it calls.`,
              });
        }
      },
    };
  },
};

export default { meta: { name: 'ce' }, rules: { 'own-expect': ownExpect } };
