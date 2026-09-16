import { describe, expect, it } from "vitest";
import {
  isBotChallenge,
  isDdgChallenge,
  mergeCookies,
  parseCookieHeader,
  parseSetCookie,
  serializeCookies,
} from "./cookies.js";

describe("cookie helpers", () => {
  it("parses a Cookie header", () => {
    expect(parseCookieHeader("__ddg1_=abc; __ddg2_=xyz")).toEqual({
      __ddg1_: "abc",
      __ddg2_: "xyz",
    });
  });

  it("parses Set-Cookie and ignores attributes", () => {
    expect(
      parseSetCookie("__ddg2_=tok; Domain=.annas-archive.pk; Path=/; HttpOnly"),
    ).toEqual({ name: "__ddg2_", value: "tok" });
  });

  it("serializes and merges", () => {
    const merged = mergeCookies({ a: "1" }, { b: "2", a: "3" });
    expect(serializeCookies(merged)).toBe("a=3; b=2");
  });

  it("detects DDoS-Guard challenge pages", () => {
    expect(isDdgChallenge("<title>DDoS-Guard</title>", 200)).toBe(true);
    expect(isDdgChallenge("<html>ok</html>", 403)).toBe(false);
    expect(isDdgChallenge("<html>ok</html>", 200)).toBe(false);
  });

  it("detects Cloudflare challenge pages", () => {
    expect(isBotChallenge("<title>Just a moment...</title>", 503)).toBe(true);
    expect(isBotChallenge("<p>Cloudflare Ray ID: abc</p>", 403)).toBe(true);
    expect(isBotChallenge("<html>temporary outage</html>", 503)).toBe(false);
  });
});
