import { describe, expect, it } from "vite-plus/test";
import {
  addToQueue,
  append,
  clearUpcoming,
  currentTrack,
  emptyQueue,
  hasNext,
  hasPrevious,
  jumpTo,
  move,
  next,
  playFrom,
  playNext,
  previous,
  type QueueState,
  remove,
  setRepeat,
  setShuffle,
  reshuffled,
  shuffled,
  upcoming,
} from "./queue";

/** Deterministic PRNG (mulberry32) so shuffles are reproducible. */
function seeded(seed = 1) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const tracks = (s: QueueState<string>) => s.items.map((i) => i.track);
const album = ["a", "b", "c", "d", "e"];

function queue(start = 0, opts: Partial<Pick<QueueState<string>, "repeat" | "shuffle">> = {}) {
  return playFrom({ ...emptyQueue<string>(), ...opts }, album, start, undefined, seeded());
}

describe("playFrom", () => {
  it("replaces the queue and starts at the chosen track", () => {
    const s = playFrom(queue(), ["x", "y", "z"], 1, { kind: "album", id: "1", name: "XYZ" });
    expect(tracks(s)).toEqual(["x", "y", "z"]);
    expect(currentTrack(s)).toBe("y");
    expect(s.source?.name).toBe("XYZ");
  });

  it("gives each entry a unique key, even for duplicate tracks", () => {
    const s = playFrom(emptyQueue<string>(), ["a", "a", "a"]);
    expect(new Set(s.items.map((i) => i.key)).size).toBe(3);
  });

  it("keeps repeat and shuffle settings", () => {
    const s = queue(2, { repeat: "all", shuffle: true });
    expect(s.repeat).toBe("all");
    expect(s.shuffle).toBe(true);
    expect(currentTrack(s)).toBe("c");
    expect(s.index).toBe(0);
    expect([...tracks(s)].sort()).toEqual(album);
  });

  it("handles an empty list", () => {
    const s = playFrom(queue(), []);
    expect(s.items).toEqual([]);
    expect(s.index).toBe(-1);
    expect(currentTrack(s)).toBeUndefined();
  });
});

describe("next", () => {
  it("advances", () => {
    expect(currentTrack(next(queue())!)).toBe("b");
  });

  it("stops at the end with repeat off", () => {
    const s = queue(4);
    expect(next(s, "ended")).toBeUndefined();
    expect(next(s, "skip")).toBeUndefined();
    expect(hasNext(s)).toBe(false);
  });

  it("wraps with repeat all", () => {
    const s = setRepeat(queue(4), "all");
    expect(hasNext(s)).toBe(true);
    expect(currentTrack(next(s)!)).toBe("a");
  });

  it("repeat one replays when a track ends, but skip still moves on", () => {
    const s = setRepeat(queue(1), "one");
    expect(next(s, "ended")).toBe(s);
    expect(currentTrack(next(s, "skip")!)).toBe("c");
  });

  it("reshuffles on wrap-around without repeating the last track", () => {
    for (let seed = 1; seed < 50; seed++) {
      let s = setRepeat(queue(0, { shuffle: true }), "all");
      s = jumpTo(s, s.items.length - 1);
      const last = s.items[s.index]!.key;
      const wrapped = next(s, "ended", seeded(seed))!;
      expect(wrapped.index).toBe(0);
      expect(wrapped.items[0]!.key).not.toBe(last);
      expect([...tracks(wrapped)].sort()).toEqual(album);
    }
  });

  it("returns undefined on an empty queue", () => {
    expect(next(emptyQueue())).toBeUndefined();
  });
});

describe("previous", () => {
  it("goes back", () => {
    expect(currentTrack(previous(queue(2))!)).toBe("b");
  });

  it("returns undefined at the start with repeat off (player restarts the track)", () => {
    expect(previous(queue(0))).toBeUndefined();
    expect(hasPrevious(queue(0))).toBe(false);
  });

  it("wraps to the end with repeat all", () => {
    expect(currentTrack(previous(setRepeat(queue(0), "all"))!)).toBe("e");
  });
});

describe("jumpTo", () => {
  it("moves to an index and ignores out-of-range", () => {
    expect(currentTrack(jumpTo(queue(), 3))).toBe("d");
    const s = queue();
    expect(jumpTo(s, 9)).toBe(s);
    expect(jumpTo(s, -1)).toBe(s);
  });
});

describe("playNext / addToQueue", () => {
  it("inserts after the current track", () => {
    const s = playNext(queue(1), ["x", "y"]);
    expect(tracks(s)).toEqual(["a", "b", "x", "y", "c", "d", "e"]);
    expect(currentTrack(s)).toBe("b");
  });

  it("queues after the current track, in the order added", () => {
    let s = addToQueue(queue(1), ["x"]);
    expect(tracks(s)).toEqual(["a", "b", "x", "c", "d", "e"]);
    expect(currentTrack(s)).toBe("b");
    s = addToQueue(s, ["y"]);
    expect(tracks(s)).toEqual(["a", "b", "x", "y", "c", "d", "e"]);
  });

  it("plays next ahead of queued tracks, which stay ahead of the list", () => {
    let s = addToQueue(queue(1), ["x"]);
    s = playNext(s, ["y"]);
    s = addToQueue(s, ["z"]);
    expect(tracks(s)).toEqual(["a", "b", "y", "x", "z", "c", "d", "e"]);
  });

  it("appends to the end", () => {
    let s = addToQueue(queue(1), ["x"]);
    s = append(s, ["y"]);
    expect(tracks(s)).toEqual(["a", "b", "x", "c", "d", "e", "y"]);
    // Appended tracks aren't queued: later additions still go before the list.
    s = addToQueue(next(s)!, ["z"]);
    expect(tracks(s)).toEqual(["a", "b", "x", "z", "c", "d", "e", "y"]);
  });

  it("makes the first added track current in an empty queue", () => {
    expect(currentTrack(addToQueue(emptyQueue<string>(), ["x", "y"]))).toBe("x");
    expect(currentTrack(playNext(emptyQueue<string>(), ["x", "y"]))).toBe("x");
  });

  it("while shuffled, inserts into both orders", () => {
    let s = queue(1, { shuffle: true }); // b is current
    s = playNext(s, ["x"]);
    s = addToQueue(s, ["y"]);
    s = append(s, ["z"]);
    expect(tracks(s).slice(1, 3)).toEqual(["x", "y"]);
    expect(tracks(s).at(-1)).toBe("z");
    const unshuffled = setShuffle(s, false);
    expect(tracks(unshuffled)).toEqual(["a", "b", "x", "y", "c", "d", "e", "z"]);
    expect(currentTrack(unshuffled)).toBe("b");
  });
});

describe("remove", () => {
  it("removes an upcoming track", () => {
    const s = remove(queue(1), 3);
    expect(tracks(s)).toEqual(["a", "b", "c", "e"]);
    expect(currentTrack(s)).toBe("b");
  });

  it("removes an earlier track and keeps the current one", () => {
    const s = remove(queue(2), 0);
    expect(currentTrack(s)).toBe("c");
    expect(s.index).toBe(1);
  });

  it("removing the current track makes the next one current", () => {
    expect(currentTrack(remove(queue(1), 1))).toBe("c");
  });

  it("removing the current last track falls back to the new last", () => {
    expect(currentTrack(remove(queue(4), 4))).toBe("d");
  });

  it("removing the only track empties the queue", () => {
    const s = remove(playFrom(emptyQueue<string>(), ["a"]), 0);
    expect(s.index).toBe(-1);
    expect(s.items).toEqual([]);
  });

  it("removes from the original order too", () => {
    let s = queue(0, { shuffle: true });
    s = remove(
      s,
      s.items.findIndex((i) => i.track === "c"),
    );
    expect(tracks(setShuffle(s, false))).toEqual(["a", "b", "d", "e"]);
  });
});

describe("move", () => {
  it("reorders upcoming tracks", () => {
    const s = move(queue(0), 4, 1);
    expect(tracks(s)).toEqual(["a", "e", "b", "c", "d"]);
    expect(currentTrack(s)).toBe("a");
  });

  it("follows the current track when it moves", () => {
    const s = move(queue(1), 1, 3);
    expect(tracks(s)).toEqual(["a", "c", "d", "b", "e"]);
    expect(currentTrack(s)).toBe("b");
    expect(s.index).toBe(3);
  });

  it("follows the current track when another moves across it", () => {
    const s = move(queue(2), 0, 4);
    expect(currentTrack(s)).toBe("c");
    expect(s.index).toBe(1);
  });

  it("ignores out-of-range moves", () => {
    const s = queue();
    expect(move(s, 0, 9)).toBe(s);
  });
});

describe("clearUpcoming", () => {
  it("keeps history and the current track", () => {
    const s = clearUpcoming(queue(2));
    expect(tracks(s)).toEqual(["a", "b", "c"]);
    expect(upcoming(s)).toEqual([]);
  });
});

describe("shuffle", () => {
  it("puts the current track first and shuffles the rest", () => {
    const s = setShuffle(queue(2), true, seeded(3));
    expect(s.index).toBe(0);
    expect(currentTrack(s)).toBe("c");
    expect([...tracks(s)].sort()).toEqual(album);
    expect(tracks(s)).not.toEqual(["c", "a", "b", "d", "e"]);
  });

  it("turning it off restores the original order at the current track", () => {
    let s = setShuffle(queue(2), true, seeded(3));
    s = next(s)!;
    const playing = currentTrack(s);
    s = setShuffle(s, false);
    expect(tracks(s)).toEqual(album);
    expect(currentTrack(s)).toBe(playing);
    expect(s.originalOrder).toBeUndefined();
  });

  it("is a no-op when unchanged", () => {
    const s = queue();
    expect(setShuffle(s, false)).toBe(s);
  });

  it("can be toggled on an empty queue", () => {
    expect(setShuffle(emptyQueue(), true).shuffle).toBe(true);
  });
});

describe("shuffled", () => {
  it("is a permutation and doesn't mutate the input", () => {
    const input = [1, 2, 3, 4, 5, 6];
    const out = shuffled(input, seeded(7));
    expect(input).toEqual([1, 2, 3, 4, 5, 6]);
    expect([...out].sort((a, b) => a - b)).toEqual(input);
  });
});

describe("reshuffled", () => {
  const songs = ["a", "b", "c"].map((id) => ({ id }));
  it("keeps every song and never starts with the last one played", () => {
    for (let seed = 1; seed < 50; seed++) {
      const out = reshuffled(songs, "b", seeded(seed)).map((s) => s.id);
      expect(out[0]).not.toBe("b");
      expect([...out].sort()).toEqual(["a", "b", "c"]);
    }
  });
  it("repeats a single song", () => {
    expect(reshuffled([{ id: "a" }], "a")).toEqual([{ id: "a" }]);
  });
});
