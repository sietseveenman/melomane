import { describe, expect, it } from "vite-plus/test";
import type { Song } from "@/api";
import { radioClaim, takenFromRadio } from "./radio";

const entry = [{ id: "a" } as Song];
const US = "melomane/a";
const THEM = "melomane/b";

describe("claiming the queue for the radio", () => {
  it("saves the queue here when this device saved it last", () => {
    expect(radioClaim({ changedBy: US, entry }, US, true)).toBe("save");
  });

  it("takes over another device's queue instead of overwriting it", () => {
    expect(radioClaim({ changedBy: THEM, entry }, US, true)).toBe("adopt");
    expect(radioClaim({ changedBy: THEM, entry }, US, false)).toBe("adopt");
  });

  it("never saves an empty queue over the one on the server", () => {
    expect(radioClaim({ changedBy: US, entry }, US, false)).toBe("adopt");
  });

  it("has nothing to claim without a queue", () => {
    expect(radioClaim(undefined, US, true)).toBe("nothing");
    expect(radioClaim({ changedBy: THEM, entry: [] }, US, true)).toBe("nothing");
    expect(radioClaim({ changedBy: THEM }, US, false)).toBe("nothing");
  });

  it("yields to a device that plays, not to one that cleared its queue", () => {
    expect(takenFromRadio({ changedBy: THEM, entry }, US)).toBe(true);
    expect(takenFromRadio({ changedBy: US, entry }, US)).toBe(false);
    expect(takenFromRadio({ changedBy: THEM, entry: [] }, US)).toBe(false);
    expect(takenFromRadio(undefined, US)).toBe(false);
  });
});
