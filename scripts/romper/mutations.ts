import { parseSync } from 'vite';

/** One way to break the code: `text` takes the place of what is between `start` and `end`. */
export interface Mutation {
  file: string;
  line: number;
  start: number;
  end: number;
  text: string;
  /** What was done, for a person. */
  what: string;
  /** The code that was there, on one line. */
  code: string;
}

interface Node {
  type: string;
  start: number;
  end: number;
  [key: string]: unknown;
}

const isNode = (value: unknown): value is Node =>
  typeof value === 'object' && value !== null && typeof (value as Node).type === 'string';

function childrenOf(node: Node): Node[] {
  return Object.values(node).flatMap((value) =>
    Array.isArray(value) ? value.filter(isNode) : isNode(value) ? [value] : [],
  );
}

const REMOVED = 'sin esto';
const ALWAYS = 'siempre cierto';
const NEVER = 'siempre falso';
const HALF = 'sin esta parte de la condición';

const COMPARISONS = new Set(['===', '!==', '==', '!=', '<', '>', '<=', '>=', 'in', 'instanceof']);
/** Statements that do something by themselves. Without a declaration, the code that uses it would not compile. */
const SIMPLE = new Set([
  'ExpressionStatement',
  'ReturnStatement',
  'ThrowStatement',
  'BreakStatement',
  'ContinueStatement',
]);
/** Bodies of `() => body` that are there for what they do. */
const EFFECTS = new Set([
  'CallExpression',
  'AssignmentExpression',
  'AwaitExpression',
  'UpdateExpression',
  'NewExpression',
]);
const TYPE_WRAPPERS = new Set(['TSAsExpression', 'TSNonNullExpression', 'TSSatisfiesExpression']);

/** Where the drawings are, one letter for each pixel. */
const DRAWINGS = /\/art\/drawings(\/|\.ts$)/;
/** Only text, numbers and lists or objects of them: in a drawing, pixels and colours. */
const isData = (node: Node): boolean =>
  node.type === 'Literal' ||
  (node.type === 'TemplateLiteral' && (node.expressions as Node[]).length === 0) ||
  (node.type === 'Property' && isData(node.value as Node)) ||
  ((node.type === 'ObjectExpression' || node.type === 'ArrayExpression') && childrenOf(node).every(isData));

const isLogical = (node: Node): boolean =>
  node.type === 'LogicalExpression' && (node.operator === '&&' || node.operator === '||');
const isBoolean = (node: Node): boolean =>
  isLogical(node) ||
  (node.type === 'BinaryExpression' && COMPARISONS.has(node.operator as string)) ||
  (node.type === 'UnaryExpression' && node.operator === '!');

/** The only statement of a body, or null. */
function only(body: Node): Node | null {
  if (body.type !== 'BlockStatement') return body;
  const inner = body.body as Node[];
  return inner.length === 1 ? inner[0] : null;
}

/**
 * Every way of breaking the lines asked for: without a statement or a property, and with a condition that always or never
 * holds, or that lost one of its parts. Conditions are still evaluated, so what they do besides answering stays.
 *
 * Not the pixels of a drawing: only looking at it tells whether one is missing. Code next to them is broken as usual.
 */
export function mutationsOf(file: string, source: string, lines: ReadonlySet<number>): Mutation[] {
  const { program, errors } = parseSync(file, source, { preserveParens: false });
  if (errors.length > 0) throw new Error(`${file}: ${errors[0].message}`);
  const starts = [0];
  for (let i = source.indexOf('\n'); i >= 0; i = source.indexOf('\n', i + 1)) starts.push(i + 1);
  const lineOf = (offset: number): number => {
    let low = 0,
      high = starts.length;
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (starts[middle] <= offset) low = middle;
      else high = middle;
    }
    return low + 1;
  };

  const found = new Map<string, Mutation>();
  const add = (node: Node, text: string, what: string, shown = node): void => {
    if (DRAWINGS.test(file) && isData(shown)) return;
    const { start, end } = node;
    const code = source.slice(shown.start, shown.end).replace(/\s+/g, ' ');
    found.set(`${start} ${end} ${text}`, { file, line: lineOf(shown.start), start, end, text, what, code });
  };
  /** Whether the change touched the node itself. What is inside the blocks it contains does not count. */
  const touched = (node: Node, end = node.end): boolean => {
    const own = new Set<number>();
    for (let line = lineOf(node.start); line <= lineOf(end); line++) own.add(line);
    const skip = (child: Node): void => {
      if (child.type === 'BlockStatement' || child.type === 'ClassBody')
        for (let line = lineOf(child.start) + 1; line < lineOf(child.end); line++) own.delete(line);
      else childrenOf(child).forEach(skip);
    };
    childrenOf(node).forEach(skip);
    return [...own].some((line) => lines.has(line));
  };

  const withComma = (node: Node): Node => {
    const comma = /^\s*,/.exec(source.slice(node.end))?.[0].length ?? 0;
    return { ...node, end: node.end + comma };
  };
  const text = (node: Node): string => source.slice(node.start, node.end);
  /** Drops one part at a time of `a && b || c`, however nested. */
  const halve = (node: Node): void => {
    if (node.type === 'UnaryExpression' && node.operator === '!') halve(node.argument as Node);
    if (!isLogical(node)) return;
    const [left, right] = [node.left as Node, node.right as Node];
    if (touched(left)) add(node, `(${text(right)})`, HALF, left);
    if (touched(right)) add(node, `(${text(left)})`, HALF, right);
    halve(left);
    halve(right);
  };
  /**
   * With comparisons instead of `true` and `false`, whose branches the compiler would not even look at: it must judge the
   * rest of the code as if somebody had written it so.
   *
   * Losing a part of `a && b` already covers that it always holds, and the same for `||` and never. */
  const force = (node: Node, { always = true, never = true } = {}): void => {
    if (!touched(node)) return;
    if (always && !(isLogical(node) && node.operator === '&&')) add(node, `((${text(node)}) || 1 > 0)`, ALWAYS);
    if (never && !(isLogical(node) && node.operator === '||')) add(node, `((${text(node)}) && 0 > 1)`, NEVER);
    halve(node);
  };

  const visit = (node: Node, parent: Node | null): void => {
    if (node.type.startsWith('TS') && !TYPE_WRAPPERS.has(node.type)) return;
    /** Conditions already dealt with here, so that they are not forced twice. */
    const done = new Set<Node>();
    const test = node.test as Node | null | undefined;
    switch (node.type) {
      case 'IfStatement':
      case 'ConditionalExpression':
        force(test!);
        done.add(test!);
        break;
      case 'WhileStatement':
      case 'DoWhileStatement':
      case 'ForStatement':
        // One that never ends says nothing about the tests.
        if (test) {
          force(test, { always: false });
          done.add(test);
        }
        break;
      case 'ForOfStatement':
      case 'ForInStatement': {
        const inner = only(node.body as Node);
        if (touched(node, (node.right as Node).end) && !(inner && SIMPLE.has(inner.type) && touched(inner)))
          add(node, '{}', REMOVED);
        break;
      }
      case 'ArrowFunctionExpression':
        if (EFFECTS.has((node.body as Node).type) && touched(node.body as Node))
          add(node.body as Node, 'undefined', REMOVED);
        break;
      case 'ObjectExpression':
        for (const property of node.properties as Node[])
          if (touched(property)) add(withComma(property), '', REMOVED, property);
        break;
      case 'ArrayExpression': {
        const items = (node.elements as (Node | null)[]).filter((item) => item !== null);
        // Only lists written one per line: in the others, a line is the whole list.
        if (items.length > 0 && lineOf(items[0].start) > lineOf(node.start))
          for (const item of items) if (touched(item)) add(withComma(item), '', REMOVED, item);
        break;
      }
      case 'SwitchStatement':
        for (const branch of node.cases as Node[])
          if (touched(branch, (branch.test as Node | null)?.end ?? branch.start)) add(branch, '', REMOVED);
        break;
      default:
        if (SIMPLE.has(node.type) && !('directive' in node && node.directive) && touched(node) && !sameAsNever(parent))
          add(node, '{}', REMOVED);
        else if (isBoolean(node)) force(node);
    }
    for (const child of childrenOf(node)) {
      // The parts of a condition were dropped along with it.
      if (done.has(child) || (isBoolean(node) && isBoolean(child))) inside(child);
      else visit(child, node.type === 'BlockStatement' && only(node) ? parent : node);
    }
  };
  /** What a condition contains besides more conditions. */
  const inside = (node: Node): void => {
    for (const child of childrenOf(node)) {
      if (isBoolean(node) && isBoolean(child)) inside(child);
      else visit(child, node);
    }
  };
  /** The only thing an `if` does: without it, or with a condition that never holds, the same happens. */
  const sameAsNever = (parent: Node | null): boolean =>
    parent?.type === 'IfStatement' && !parent.alternate && touched(parent.test as Node);
  visit(program as unknown as Node, null);
  return [...found.values()].toSorted((a, b) => a.start - b.start || a.end - b.end);
}

export const apply = (source: string, { start, end, text }: Mutation): string =>
  source.slice(0, start) + text + source.slice(end);
