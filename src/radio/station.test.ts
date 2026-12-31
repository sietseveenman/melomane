import { describe, expect, it } from "vite-plus/test";
import { checkStation, checkStreamUrl, testResult, tidyStation } from "./station";

const good = { name: "A", streamUrl: "https://a.example/live", homePageUrl: "" };

describe("tidyStation", () => {
  it("trims, and adds a missing scheme", () => {
    expect(
      tidyStation({
        name: " A ",
        streamUrl: " a.example:8000/live ",
        homePageUrl: "www.a.example",
      }),
    ).toEqual({
      name: "A",
      streamUrl: "https://a.example:8000/live",
      homePageUrl: "https://www.a.example",
    });
  });

  it("keeps a scheme, and an empty homepage", () => {
    const http = { ...good, streamUrl: "HTTP://a.example/live" };
    expect(tidyStation(http)).toEqual(http);
  });
});

describe("checkStation", () => {
  it("accepts a station with or without a homepage", () => {
    expect(checkStation(good, ["B"])).toBeUndefined();
    expect(checkStation({ ...good, homePageUrl: "https://a.example/" }, [])).toBeUndefined();
  });

  it("points at the first field that's wrong", () => {
    expect(checkStation({ ...good, name: "", streamUrl: "" }, [])?.field).toBe("name");
    expect(checkStation(good, ["A"])?.message).toMatch(/already/);
    expect(checkStation({ ...good, streamUrl: "" }, [])?.field).toBe("streamUrl");
    expect(checkStation({ ...good, homePageUrl: "ftp://a.example" }, [])?.field).toBe(
      "homePageUrl",
    );
  });

  it("refuses addresses that can't be a stream", () => {
    expect(checkStreamUrl("https://not an address")).toMatch(/web address/);
    expect(checkStreamUrl("file:///a.mp3")).toMatch(/web address/);
    expect(checkStreamUrl("javascript:alert(1)")).toMatch(/web address/);
    expect(checkStreamUrl("https://a.example/listen.pls?x=1")).toMatch(/playlist file/);
    expect(checkStreamUrl("https://a.example/listen.m3u")).toMatch(/playlist file/);
    expect(checkStreamUrl("https://a.example/listen.m3u8")).toBeUndefined();
    expect(checkStreamUrl("http://a.example/live")).toBeUndefined();
  });
});

describe("testResult", () => {
  it("says whether it plays, and what works on it", () => {
    expect(testResult({ status: "off", plain: false }, true)).toBeUndefined();
    expect(testResult({ status: "live", plain: false }, true)).toMatch(/with equaliser and vis/);
    expect(testResult({ status: "live", plain: true }, true)).toMatch(/without equaliser and vis/);
    expect(testResult({ status: "live", plain: true }, false)).toMatch(/without equaliser:/);
    expect(testResult({ status: "live", plain: false }, false)).toBe("It plays, with equaliser.");
    expect(testResult({ status: "error", plain: false, error: "Gone." }, true)).toBe("Gone.");
  });
});
