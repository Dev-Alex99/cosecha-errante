import { existsSync, readFileSync } from 'node:fs';
import { SourceMap } from 'node:module';
import { join } from 'node:path';

/** What Chrome says of each function that asked for memory: how much, and who had called it. */
export interface AllocationNode {
  callFrame: { functionName: string; url: string; lineNumber: number; columnNumber: number };
  selfSize: number;
  children: AllocationNode[];
}

/** What one function leaves behind. */
export interface Share {
  name: string;
  /** Where it is written: pixi.js/lib/..., client/src/... Without maps, the script of the build. */
  file: string;
  /** In MB/s. */
  rate: number;
}

export interface Garbage {
  rate: number;
  /** The one that leaves most, first. */
  shares: Share[];
}

/** Turns a place of the build into the file it comes from, if it was built with maps. */
class Sources {
  private readonly maps = new Map<string, SourceMap | null>();
  private readonly dist: string;

  constructor(dist: string) {
    this.dist = dist;
  }

  /** Lines and columns from 0, as Chrome counts them. */
  fileOf(script: string, line: number, column: number): string {
    let map = this.maps.get(script);
    if (map === undefined) {
      const path = join(this.dist, `${script}.map`);
      map = existsSync(path) ? new SourceMap(JSON.parse(readFileSync(path, 'utf8'))) : null;
      this.maps.set(script, map);
    }
    const entry = map?.findEntry(line, column);
    if (!entry || !('originalSource' in entry)) return script;
    return entry.originalSource.replace(/^.*\/node_modules\//, '').replace(/^(\.\.\/)+packages\//, '');
  }
}

/** Every byte the game asked for in some seconds, already collected or not, by function. */
export function readGarbage(root: AllocationNode, url: string, dist: string, seconds: number): Garbage {
  const sources = new Sources(dist);
  const shares = new Map<string, Share>();
  let rate = 0;
  const visit = (node: AllocationNode, owner: AllocationNode['callFrame'] | null): void => {
    // What the engine or the browser allocates belongs to the function of the game that called them.
    const own = node.callFrame.url.startsWith(url) ? node.callFrame : owner;
    if (own !== null && node.selfSize > 0) {
      const mb = node.selfSize / 1e6 / seconds;
      rate += mb;
      const place = `${own.url} ${own.lineNumber} ${own.columnNumber}`;
      let share = shares.get(place);
      if (!share) {
        const file = sources.fileOf(new URL(own.url).pathname, own.lineNumber, own.columnNumber);
        shares.set(place, (share = { name: own.functionName || '(anónima)', file, rate: 0 }));
      }
      share.rate += mb;
    }
    for (const child of node.children) visit(child, own);
  };
  visit(root, null);
  return { rate, shares: [...shares.values()].toSorted((a, b) => b.rate - a.rate) };
}
