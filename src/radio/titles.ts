// When to ask the playing station for its song title (icy.ts): as soon as it plays, then now and
// then. Each time costs a connection and some data, so a station that can't be read is asked
// once, and one that never has a title a few times; then not again until the app reloads.

/** An answer that takes longer is as good as none (ms). */
export const TIMEOUT_MS = 10_000;
/** Times to ask a station that has shown no title so far. */
export const PATIENCE = 3;

export function createTitles(options: {
  /** The current title or undefined; rejects when it can't be read. */
  read: (url: string, signal: AbortSignal) => Promise<string | undefined>;
  onTitle: (title: string | undefined) => void;
  /** The time between two reads (ms), asked again each time. */
  interval: () => number;
}) {
  const { read, onTitle, interval } = options;
  let url: string | undefined;
  /** When this station was last asked; undefined before the first time. */
  let askedAt: number | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** The read going on now. */
  let reading: AbortController | undefined;
  /** Stations that have shown a title. */
  const known = new Set<string>();
  /** Times the others were asked in vain. */
  const misses = new Map<string, number>();

  function pause() {
    clearTimeout(timer);
    timer = undefined;
    reading?.abort();
    reading = undefined;
  }

  function schedule(ms: number) {
    if ((misses.get(url!) ?? 0) < PATIENCE) timer = setTimeout(ask, ms);
  }

  async function ask() {
    const from = url!;
    const mine = (reading = new AbortController());
    askedAt = Date.now();
    timer = setTimeout(() => mine.abort(), TIMEOUT_MS);
    let title: string | undefined;
    let failed = false;
    try {
      title = await read(from, mine.signal);
    } catch {
      failed = true;
    }
    if (reading !== mine) return; // paused, or on to another station
    clearTimeout(timer);
    reading = undefined;
    if (title) {
      known.add(from);
      misses.delete(from);
    } else if (!known.has(from)) {
      misses.set(from, failed ? PATIENCE : (misses.get(from) ?? 0) + 1);
    }
    // A known station's hiccup keeps the title it had.
    if (!failed) onTitle(title);
    schedule(interval());
  }

  return {
    /** Tell it what's tuned (undefined while off), and whether it can be read now. */
    follow(to: string | undefined, live: boolean) {
      if (to !== url) {
        pause();
        url = to;
        askedAt = undefined;
        onTitle(undefined);
      }
      if (!url || !live) return pause();
      if (timer) return;
      // Back from buffering: not sooner than it would have been.
      schedule(askedAt === undefined ? 0 : Math.max(0, askedAt + interval() - Date.now()));
    },
  };
}
