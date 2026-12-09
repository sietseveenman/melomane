import { describe, expect, it } from "vite-plus/test";
import { md5 } from "./md5";

describe("md5", () => {
  it.each([
    // RFC 1321 test suite
    ["", "d41d8cd98f00b204e9800998ecf8427e"],
    ["a", "0cc175b9c0f1b6a831c399e269772661"],
    ["abc", "900150983cd24fb0d6963f7d28e17f72"],
    ["message digest", "f96b697d7cb7938d525a2f31aaf161d0"],
    ["abcdefghijklmnopqrstuvwxyz", "c3fcd3d76192e4007dfb496cca67e13b"],
    [
      "12345678901234567890123456789012345678901234567890123456789012345678901234567890",
      "57edf4a22be3c955ac49da2e2107b67a",
    ],
    // Subsonic API docs example: password "sesame", salt "c19b2d"
    ["sesamec19b2d", "26719a1196d2a940705a59634eb18eab"],
  ])("md5(%j)", (input, expected) => {
    expect(md5(input)).toBe(expected);
  });

  it("matches node:crypto for UTF-8 and block-boundary lengths", async () => {
    const { createHash } = await import("node:crypto");
    const inputs = [
      "héllo wörld",
      "🎵",
      "x".repeat(55),
      "x".repeat(56),
      "x".repeat(64),
      "x".repeat(1000),
    ];
    for (const input of inputs) {
      expect(md5(input)).toBe(createHash("md5").update(input, "utf8").digest("hex"));
    }
  });
});
