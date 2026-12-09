import { describe, expect, it } from "vite-plus/test";
import { clientName, deviceLabel, parseClientName } from "./device";

describe("device", () => {
  it("labels common user agents", () => {
    const pixel =
      "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";
    const mac =
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";
    const win = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0";
    expect(deviceLabel(pixel)).toBe("Android · Chrome");
    expect(deviceLabel(mac)).toBe("Mac · Safari");
    expect(deviceLabel(win)).toBe("Windows · Firefox");
    expect(deviceLabel("")).toBe("Browser");
  });

  it("round-trips the client name", () => {
    expect(clientName("ab12", "Mac · Safari")).toBe("melomane/ab12 (Mac · Safari)");
    expect(parseClientName("melomane/ab12 (Mac · Safari)")).toEqual({
      deviceId: "ab12",
      label: "Mac · Safari",
    });
    expect(parseClientName("melomane/ab12")).toEqual({ deviceId: "ab12", label: "another device" });
    expect(parseClientName("Feishin")).toEqual({ label: "Feishin" });
  });
});
