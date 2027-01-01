import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { join } from 'node:path';

/**
 * An order as somebody writes it in a field, in the words that a shell would make of it: "a; b" is a single one. No shell
 * ever reads it. It starts with one of `commands`.
 */
export function readOrder(text: string, commands: readonly string[]): string[] {
  const words = (text.match(/(?:"[^"]*"|'[^']*'|[^\s"'])+/g) ?? []).map((word) =>
    word.replaceAll(/"([^"]*)"|'([^']*)'/g, (_, double?: string, single?: string) => double ?? single ?? ''),
  );
  if (/["']/.test(text.replaceAll(/"[^"]*"|'[^']*'/g, ''))) throw new Error('la orden tiene unas comillas sin cerrar');
  if (!commands.includes(words[0]))
    throw new Error(`"${words[0] ?? ''}" no vale; la orden empieza por ${commands.join(' o ')}, sin pnpm`);
  // Here they are what each machine is told, not what somebody asks for.
  const own = words.find((word) => /^--(parte|juntar|repartir)(=|$)/.test(word));
  if (own) throw new Error(`${own} lo pone el flujo: en la orden no vale`);
  return words;
}

/**
 * What each machine of a workflow runs: the order that somebody has written, for its part or to join them all. The order
 * comes in the environment and goes on as a list of words.
 */
export async function runOrder(commands: readonly string[]): Promise<void> {
  try {
    const [command, ...args] = readOrder(process.env['ORDEN'] ?? '', commands);
    const child = spawn(
      process.execPath,
      [join(import.meta.dirname, '..', `${command}.ts`), ...args, ...process.argv.slice(2)],
      { stdio: 'inherit' },
    );
    const [status] = (await once(child, 'exit')) as [number | null];
    process.exitCode = status ?? 1;
  } catch (error) {
    console.error(`error: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
