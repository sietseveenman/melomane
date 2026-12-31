import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { createBlockReader, fetchTitle, songTitle, titleIn } from "./icy";

const utf8 = (text: string) => new TextEncoder().encode(text);

/** A block as stations send it: length byte, text, zeros. */
function block(text: string | Uint8Array) {
  const bytes = typeof text === "string" ? utf8(text) : text;
  const n = Math.ceil(bytes.length / 16);
  const out = new Uint8Array(1 + n * 16);
  out[0] = n;
  out.set(bytes, 1);
  return out;
}
const EVERY = 10;
const audio = new Uint8Array(EVERY).fill(200);
/** A stream with these blocks. */
const stream = (...blocks: Uint8Array[]) =>
  Uint8Array.from(blocks.flatMap((b) => [...audio, ...b]));

describe("createBlockReader", () => {
  const bytes = stream(block("StreamTitle='A - B';"), block(""), block("StreamTitle='C';"));

  it.each([1, 3, 16, 17, 1000])("finds the blocks in chunks of %i bytes", (size) => {
    const read = createBlockReader(EVERY);
    const blocks = [];
    for (let i = 0; i < bytes.length; i += size) blocks.push(...read(bytes.subarray(i, i + size)));
    expect(blocks.map(titleIn)).toEqual(["A - B", undefined, "C"]);
    expect(blocks[1]).toHaveLength(0);
  });
});

describe("titleIn", () => {
  const title = (text: string) => titleIn(utf8(text));

  it("reads the title, whatever else is there", () => {
    expect(title("StreamTitle='A - B';StreamUrl='https://a.example/';\0\0")).toBe("A - B");
    expect(title("StreamUrl='x';StreamTitle='A - B';")).toBe("A - B");
    expect(title("StreamTitle='A - B'")).toBe("A - B");
  });

  it("keeps quotes and semicolons in it", () => {
    expect(title("StreamTitle='Guns N' Roses - Sweet Child O' Mine';StreamUrl='';")).toBe(
      "Guns N' Roses - Sweet Child O' Mine",
    );
    expect(title("StreamTitle='A; B - 'C'';")).toBe("A; B - 'C'");
  });

  it("is undefined without one", () => {
    expect(title("")).toBeUndefined();
    expect(title("StreamTitle='';StreamUrl='x';")).toBeUndefined();
    expect(title("StreamTitle='  ';")).toBeUndefined();
    expect(title("StreamUrl='x';")).toBeUndefined();
  });

  it("reads UTF-8, and Windows-1252 from older stations", () => {
    expect(title("StreamTitle='Björk - Jóga';")).toBe("Björk - Jóga");
    const old = Uint8Array.from("StreamTitle='Björk - Jóga';", (c) => c.charCodeAt(0));
    expect(titleIn(old)).toBe("Björk - Jóga");
  });
});

describe("songTitle", () => {
  it("leaves out what isn't a song", () => {
    expect(songTitle("A - B", "KEXP")).toBe("A - B");
    expect(songTitle(" - ", "KEXP")).toBeUndefined();
    expect(songTitle("kexp", "KEXP ")).toBeUndefined();
    expect(songTitle(undefined, "KEXP")).toBeUndefined();
    expect(songTitle("米津玄師", "KEXP")).toBe("米津玄師");
  });
});

describe("fetchTitle", () => {
  afterEach(() => vi.unstubAllGlobals());

  /** A live stream that sends these blocks one by one. */
  function answer(blocks: Uint8Array[], headers: Record<string, string>) {
    const cancel = vi.fn();
    const body = new ReadableStream<Uint8Array<ArrayBuffer>>({
      pull(c) {
        const next = blocks.shift();
        if (next) c.enqueue(stream(next));
      },
      cancel,
    });
    const fetch = vi.fn(
      async (_url: string, _init: RequestInit) => new Response(body, { headers }),
    );
    vi.stubGlobal("fetch", fetch);
    return { cancel, fetch };
  }
  const get = () => fetchTitle("https://a.example/live", new AbortController().signal);
  const icy = { "icy-metaint": String(EVERY) };

  it("asks for the metadata, and disconnects with the title in", async () => {
    const { cancel, fetch } = answer([block("StreamTitle='A - B';")], icy);
    expect(await get()).toBe("A - B");
    expect(fetch.mock.calls[0]![1].headers).toEqual({ "Icy-MetaData": "1" });
    expect(cancel).toHaveBeenCalled();
  });

  it("looks past an empty first block, but not on and on", async () => {
    answer([block(""), block("StreamTitle='A';")], icy);
    expect(await get()).toBe("A");
    const { cancel } = answer([block(""), block(""), block("StreamTitle='A';")], icy);
    expect(await get()).toBeUndefined();
    expect(cancel).toHaveBeenCalled();
  });

  it("throws when the station doesn't say where the blocks are", async () => {
    const { cancel } = answer([block("StreamTitle='A';")], {});
    await expect(get()).rejects.toThrow();
    expect(cancel).toHaveBeenCalled();
  });
});
