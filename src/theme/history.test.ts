import { describe, expect, it } from "vite-plus/test";
import { dropIdle, EMPTY, LIMIT, parseHistory, record, redo, undo } from "./history";
import { DEFAULTS, ORIGINAL, type Theme } from "./theme";

const A: Theme = { ...ORIGINAL, tone: "sage" };
const B: Theme = { ...ORIGINAL, tone: "smoke" };

describe("theme history", () => {
  it("undoes and redoes step by step", () => {
    const h = record(record(EMPTY, DEFAULTS), A); // DEFAULTS → A → B
    const one = undo(h, B)!;
    expect(one.theme).toEqual(A);
    const two = undo(one.history, one.theme)!;
    expect(two.theme).toEqual(DEFAULTS);
    expect(undo(two.history, two.theme)).toBeUndefined();
    const three = redo(two.history, two.theme)!;
    expect(three.theme).toEqual(A);
    const four = redo(three.history, three.theme)!;
    expect(four.theme).toEqual(B);
    expect(four.history).toEqual(h);
    expect(redo(four.history, four.theme)).toBeUndefined();
  });
  it("forgets what was undone on a new change", () => {
    const back = undo(record(EMPTY, DEFAULTS), A)!;
    expect(record(back.history, back.theme)).toEqual({ past: [DEFAULTS], future: [] });
  });
  it("keeps the latest steps", () => {
    let h = EMPTY;
    for (let i = 0; i < LIMIT + 5; i++) h = record(h, i === LIMIT + 4 ? B : A);
    expect(h.past).toHaveLength(LIMIT);
    expect(h.past.at(-1)).toEqual(B);
  });
  it("drops a step that ended where it began", () => {
    const h = record(record(EMPTY, DEFAULTS), A);
    expect(dropIdle(h, { ...A }).past).toEqual([DEFAULTS]);
    expect(dropIdle(h, B)).toBe(h);
    expect(dropIdle(EMPTY, B)).toBe(EMPTY);
  });
});

describe("parseHistory", () => {
  it("round-trips a history", () => {
    const h = { past: [DEFAULTS, A], future: [B] };
    expect(parseHistory(JSON.stringify(h))).toEqual(h);
  });
  it("is empty for missing or corrupt data", () => {
    for (const json of [null, "{not json", "null", "42", '{"past":"x"}']) {
      expect(parseHistory(json)).toEqual(EMPTY);
    }
  });
  it("mends invalid themes", () => {
    const { past } = parseHistory('{"past":[null,{"tone":"sage","relief":99}]}');
    expect(past).toEqual([DEFAULTS, A]);
  });
});
