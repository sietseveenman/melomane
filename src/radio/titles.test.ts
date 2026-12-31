import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createTitles, PATIENCE, TIMEOUT_MS } from "./titles";

const A = "https://a.example/live";
const B = "https://b.example/live";
const EVERY = 30_000;

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function setup(answer: (url: string) => string | undefined | Promise<string | undefined>) {
  const read = vi.fn(async (url: string, _signal: AbortSignal) => answer(url));
  const shown: (string | undefined)[] = [];
  const titles = createTitles({ read, onTitle: (t) => shown.push(t), interval: () => EVERY });
  return { read, shown, titles, last: () => shown.at(-1) };
}
const wait = (ms = 0) => vi.advanceTimersByTimeAsync(ms);
const fail = () => Promise.reject(new TypeError("Failed to fetch"));

describe("createTitles", () => {
  it("asks once the station plays, then at intervals", async () => {
    let n = 0;
    const { read, titles, last } = setup(() => `Song ${++n}`);
    titles.follow(A, false);
    await wait(EVERY);
    expect(read).not.toHaveBeenCalled();
    titles.follow(A, true);
    await wait();
    expect(last()).toBe("Song 1");
    await wait(EVERY - 1);
    expect(last()).toBe("Song 1");
    await wait(1);
    expect(last()).toBe("Song 2");
  });

  it("keeps the title while buffering, and doesn't ask sooner for it", async () => {
    const { read, titles, last } = setup(() => "Song");
    titles.follow(A, true);
    await wait(10_000);
    titles.follow(A, false);
    await wait(5000);
    titles.follow(A, true);
    expect(last()).toBe("Song");
    await wait(EVERY - 15_001);
    expect(read).toHaveBeenCalledTimes(1);
    await wait(1);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("forgets the title when switched off, and asks at once when back on", async () => {
    const { read, titles, last } = setup(() => "Song");
    titles.follow(A, true);
    await wait(1000);
    titles.follow(undefined, false);
    expect(last()).toBeUndefined();
    await wait(EVERY * 3);
    expect(read).toHaveBeenCalledTimes(1);
    titles.follow(A, true);
    await wait();
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("drops an answer from the station before", async () => {
    let answer!: (t: string) => void;
    const { read, titles, last } = setup((url) =>
      url === A ? new Promise<string>((ok) => (answer = ok)) : "From B",
    );
    titles.follow(A, true);
    await wait();
    titles.follow(B, true);
    expect(read.mock.calls[0]![1].aborted).toBe(true);
    await wait();
    answer("From A");
    await wait();
    expect(last()).toBe("From B");
  });

  it("asks a station that can't be read only once", async () => {
    const { read, titles } = setup(fail);
    titles.follow(A, true);
    await wait(EVERY * 5);
    titles.follow(undefined, false);
    titles.follow(A, true);
    await wait(EVERY);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("gives up on a station without titles after a few times", async () => {
    const { read, titles } = setup(() => undefined);
    titles.follow(A, true);
    await wait(EVERY * 10);
    expect(read).toHaveBeenCalledTimes(PATIENCE);
  });

  it("keeps asking one that had a title before, and shows it through a hiccup", async () => {
    const answers = ["Song", fail, undefined, undefined, undefined, undefined, "Next"];
    const { titles, shown } = setup(() => {
      const a = answers.shift();
      return typeof a === "function" ? a() : a;
    });
    titles.follow(A, true);
    await wait(EVERY);
    expect(shown.at(-1)).toBe("Song");
    await wait(EVERY);
    expect(shown.at(-1)).toBeUndefined(); // the news, say
    await wait(EVERY * 4);
    expect(shown.at(-1)).toBe("Next");
  });

  it("doesn't wait forever for an answer", async () => {
    const { read, titles } = setup(() => new Promise(() => {}));
    titles.follow(A, true);
    await wait(TIMEOUT_MS);
    expect(read.mock.calls[0]![1].aborted).toBe(true);
  });
});
