import { describe, expect, it } from "vite-plus/test";
import { DEFAULT_SOUND_LEVEL, isSoundLevel, SOUND_LEVEL_NAMES, SOUND_LEVELS } from "./levels";

describe("sound levels", () => {
  it("run off to loud, off silent", () => {
    expect(SOUND_LEVEL_NAMES).toEqual(["off", "low", "mid", "high"]);
    const volumes = SOUND_LEVEL_NAMES.map((l) => SOUND_LEVELS[l]);
    expect(volumes[0]).toBe(0);
    expect(volumes).toEqual([...volumes].sort((a, b) => a - b));
  });
  it("recognise stored values, and nothing else", () => {
    for (const l of SOUND_LEVEL_NAMES) expect(isSoundLevel(l)).toBe(true);
    for (const v of [null, "on", "", "toString", 1]) expect(isSoundLevel(v)).toBe(false);
    expect(isSoundLevel(DEFAULT_SOUND_LEVEL)).toBe(true);
  });
});
