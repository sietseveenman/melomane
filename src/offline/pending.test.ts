import { describe, expect, it } from "vite-plus/test";
import { enqueue, parsePending, settle, type PendingAction } from "./pending";

const action = (key: string, at: number, payload: unknown = null): PendingAction => ({
  type: "t",
  key,
  payload,
  at,
});

describe("pending actions", () => {
  it("keeps only the last intent per key, at the end", () => {
    let q = enqueue([], action("a", 1, "on"));
    q = enqueue(q, action("b", 2));
    q = enqueue(q, action("a", 3, "off"));
    expect(q.map((a) => [a.key, a.payload])).toEqual([
      ["b", null],
      ["a", "off"],
    ]);
  });

  it("settles only the action that was sent, not a newer one with its key", () => {
    const sent = action("a", 1, "on");
    const newer = action("a", 2, "off");
    expect(settle(enqueue([], sent), sent)).toEqual([]);
    expect(settle(enqueue([sent], newer), sent)).toEqual([newer]);
  });

  it("parses stored actions, ignoring junk", () => {
    const stored = JSON.stringify([action("a", 1), { key: "x" }, null]);
    expect(parsePending(stored)).toEqual([action("a", 1)]);
    expect(parsePending("{")).toEqual([]);
    expect(parsePending(null)).toEqual([]);
  });
});
