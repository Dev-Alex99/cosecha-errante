/**
 * What some things were like before a tick. It writes over the copies of the last one: new objects for all of them, tick
 * after tick, cost as much as the game that is measured.
 */
export class Copies<T, From = T> {
  length = 0;
  private readonly items: T[] = [];
  private readonly create: (from: From) => T;
  private readonly write: (to: T, from: From) => void;

  constructor(create: (from: From) => T, write: (to: T, from: From) => void) {
    this.create = create;
    this.write = write;
  }

  add(from: From): void {
    if (this.length === this.items.length) this.items.push(this.create(from));
    else this.write(this.items[this.length], from);
    this.length++;
  }

  at(i: number): T {
    return this.items[i];
  }
}

/**
 * Finds by id in a list that keeps its order from one tick to the next, whoever asks for them in that order too: almost
 * always it is the next one. In any other order it also finds them, only later.
 */
export function finder<T extends { id: number }>(list: readonly T[]): (id: number) => T | undefined {
  let next = 0;
  return (id) => {
    for (let i = 0; i < list.length; i++) {
      const at = (next + i) % list.length;
      if (list[at].id !== id) continue;
      next = at + 1;
      return list[at];
    }
    return undefined;
  };
}
