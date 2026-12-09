import { describe, expect, it } from "vite-plus/test";
import { fromServer, sameQueue, savedElsewhere, toSave } from "./playQueue";

const t = (id: string) => ({ id });

describe("play queue", () => {
  it("saves ids, the current track and the position in ms", () => {
    expect(toSave([t("a"), t("b")], 1, 12.3456)).toEqual({
      ids: ["a", "b"],
      current: "b",
      position: 12346,
    });
    expect(toSave([], -1, 0)).toEqual({ ids: [], current: undefined, position: 0 });
  });

  it("restores the current track and position", () => {
    expect(fromServer({ entry: [t("a"), t("b")], current: "b", position: 1500 })).toEqual({
      tracks: [t("a"), t("b")],
      index: 1,
      position: 1.5,
    });
    expect(fromServer({ entry: [t("a")], current: "gone" })).toMatchObject({
      index: 0,
      position: 0,
    });
    expect(fromServer({})).toBeUndefined();
  });

  it("yields only to a queue saved by another client", () => {
    expect(savedElsewhere({ changedBy: "melomane/b" }, "melomane/a")).toBe(true);
    expect(savedElsewhere({ changedBy: "melomane/a" }, "melomane/a")).toBe(false);
    expect(savedElsewhere({ changedBy: "" }, "melomane/a")).toBe(false);
    expect(savedElsewhere(undefined, "melomane/a")).toBe(false);
  });

  it("compares queues with some position tolerance", () => {
    const q = { tracks: [t("a"), t("b")], index: 0, position: 10 };
    expect(sameQueue(q, { ...q, position: 13 })).toBe(true);
    expect(sameQueue(q, { ...q, position: 30 })).toBe(false);
    expect(sameQueue(q, { ...q, index: 1 })).toBe(false);
    expect(sameQueue(q, { ...q, tracks: [t("a")] })).toBe(false);
  });
});
