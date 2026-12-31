import { execFile, execFileSync, spawn } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);

/** Runs docker and returns what it prints. If it fails, the error carries its message. */
export async function docker(...args: string[]): Promise<string> {
  return (await run('docker', args, { maxBuffer: 64 * 1024 * 1024 })).stdout.trim();
}

/** Everything this run creates carries its name, and only that is removed. */
export const NAME = `cosecha-imagen-${process.pid}`;

const containers = new Set<string>();

/** Starts a container in the network of this run, where the others reach it by its short name. */
export async function start(name: string, options: string[], image: string, ...command: string[]): Promise<void> {
  const full = `${NAME}-${name}`;
  containers.add(full);
  await docker('run', '-d', '--name', full, '--network', NAME, '--network-alias', name, ...options, image, ...command);
}

export const containerOf = (name: string): string => `${NAME}-${name}`;

/** What has to outlive a container that is replaced. */
export const VOLUME = `${NAME}-pueblos`;
/** Takes it away at once, without letting it say anything. */
export const remove = (name: string): Promise<string> => docker('rm', '--force', containerOf(name));

/** What the container has written on its standard output, by lines. */
export const logOf = async (name: string): Promise<string[]> =>
  (await docker('logs', containerOf(name))).split('\n').filter(Boolean);

/** Shows the progress, which can take minutes the first time. */
export async function build(root: string, version: string): Promise<void> {
  const args = ['build', '--tag', NAME, '--build-arg', `CODE_VERSION=${version}`, root];
  const child = spawn('docker', args, { stdio: ['ignore', 'inherit', 'inherit'] });
  const code = await new Promise((resolve, reject) => child.once('exit', resolve).once('error', reject));
  if (code !== 0) throw new Error('la imagen no se pudo construir');
}

/** Leaves nothing of this run. The images it starts from stay, for the next one. Synchronous: it is the last thing done. */
export function removeAll(): void {
  const quietly = (...args: string[]): void => {
    try {
      execFileSync('docker', args, { stdio: 'ignore' });
    } catch {
      // It was not created.
    }
  };
  for (const name of containers) quietly('rm', '--force', '--volumes', name);
  quietly('network', 'rm', NAME);
  quietly('volume', 'rm', VOLUME);
  quietly('image', 'rm', NAME);
}
