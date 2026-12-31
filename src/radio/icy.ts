// The current song, from the stream itself (ICY metadata). Asked for with an "Icy-MetaData: 1"
// header, a station puts a block of text in its audio every `icy-metaint` bytes: a length byte
// (times 16), then "StreamTitle='Artist - Title';StreamUrl='…';" padded with zeros. Blocks are
// empty while nothing changed; the first one after connecting should have the current title.
//
// An <audio> element keeps this to itself, so it takes a request of its own, dropped as soon as
// the title is in. The station has to allow that header and show `icy-metaint` (CORS); few do.

/** Blocks to look at before deciding there's no title now. */
const BLOCKS = 2;

/** Takes a stream in chunks; returns the metadata blocks completed by each, empty ones too. */
export function createBlockReader(every: number) {
  /** Audio bytes to skip before the next length byte. */
  let audio = every;
  /** The block being filled; undefined in the audio. */
  let block: Uint8Array<ArrayBuffer> | undefined;
  let filled = 0;
  return (chunk: Uint8Array): Uint8Array<ArrayBuffer>[] => {
    const done: Uint8Array<ArrayBuffer>[] = [];
    let at = 0;
    while (at < chunk.length) {
      if (block) {
        const part = chunk.subarray(at, at + block.length - filled);
        block.set(part, filled);
        filled += part.length;
        at += part.length;
      } else if (audio > 0) {
        const skip = Math.min(audio, chunk.length - at);
        audio -= skip;
        at += skip;
        continue;
      } else {
        block = new Uint8Array(chunk[at++]! * 16);
        filled = 0;
      }
      if (filled < block.length) continue;
      done.push(block);
      block = undefined;
      audio = every;
    }
    return done;
  };
}

/** UTF-8, or else what older stations send. */
function decode(bytes: Uint8Array<ArrayBuffer>) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** A block's title; undefined when it has none. */
export function titleIn(block: Uint8Array<ArrayBuffer>): string | undefined {
  const end = block.indexOf(0);
  const text = decode(end < 0 ? block : block.slice(0, end));
  // Quotes in a title aren't escaped: it ends at the one before the next field, or the last.
  const title = /StreamTitle='(.*?)'\s*;?\s*(?=\w+='|$)/is.exec(text)?.[1];
  return title?.replace(/\s+/g, " ").trim() || undefined;
}

/** What to show of it: not a lone dash, or the station's own name. */
export function songTitle(title: string | undefined, stationName: string): string | undefined {
  if (!title || !/[\p{L}\p{N}]/u.test(title)) return;
  return title.toLowerCase() === stationName.trim().toLowerCase() ? undefined : title;
}

/**
 * The title playing now, or undefined when the station has none to give. Throws when it can't be
 * read: refused, unreachable or not in the stream.
 */
export async function fetchTitle(url: string, signal: AbortSignal): Promise<string | undefined> {
  const response = await fetch(url, {
    headers: { "Icy-MetaData": "1" },
    cache: "no-store",
    signal,
  });
  const reader = response.body?.getReader();
  try {
    const every = Number(response.headers.get("icy-metaint"));
    if (!response.ok || !reader || !Number.isInteger(every) || every <= 0) {
      throw new Error("No titles in this stream");
    }
    const read = createBlockReader(every);
    for (let blocks = 0; blocks < BLOCKS;) {
      const { done, value } = await reader.read();
      if (done) break;
      for (const block of read(value)) {
        const title = titleIn(block);
        if (title) return title;
        blocks++;
      }
    }
  } finally {
    reader?.cancel().catch(() => {}); // disconnects
  }
}
