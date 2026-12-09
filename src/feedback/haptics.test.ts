import { describe, expect, it } from "vite-plus/test";
import { isHapticLevel, pulseMs } from "./haptics";

describe("haptics", () => {
  it("pulses longer at high, not at all when off", () => {
    expect(pulseMs("toggle", "off")).toBe(0);
    expect(pulseMs("toggle", "low")).toBeLessThan(pulseMs("toggle", "high"));
  });
  it("knows its levels", () => {
    expect(isHapticLevel("high")).toBe(true);
    expect(isHapticLevel("loud")).toBe(false);
  });
});
