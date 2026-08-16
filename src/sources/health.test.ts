import { describe, expect, it } from "vitest";
import {
  errorBrief,
  formatHealthLine,
  groupMirrorHealth,
  shortHost,
  upsertMirror,
} from "./health.js";
import type { MirrorHealth } from "./types.js";

describe("shortHost", () => {
  it("keeps the public suffix token", () => {
    expect(shortHost("annas-archive.pk")).toBe("pk");
    expect(shortHost("https://libgen.li")).toBe("li");
  });
});

describe("errorBrief", () => {
  it("collapses DDoS-Guard and HTTP statuses", () => {
    expect(errorBrief("DDoS-Guard challenge on annas-archive.pk")).toBe("DDoS-Guard");
    expect(errorBrief("HTTP 403 for https://annas-archive.gl/search?q=x")).toBe("HTTP 403");
    expect(errorBrief("The operation was aborted due to timeout")).toBe("timeout");
  });
});

describe("formatHealthLine", () => {
  it("shows a collapsed AA failure next to a live LibGen host", () => {
    const mirrors: MirrorHealth[] = [
      { source: "anna", host: "annas-archive.pk", state: "down", error: "DDoS-Guard challenge" },
      { source: "anna", host: "annas-archive.gd", state: "down", error: "DDoS-Guard challenge" },
      { source: "libgen", host: "libgen.li", state: "up" },
    ];
    expect(formatHealthLine(mirrors)).toBe("AA ✗ DDoS-Guard  ·  LG ✓ li");
    expect(groupMirrorHealth(mirrors).map((g) => g.state)).toEqual(["down", "up"]);
  });

  it("renders source-level checking before hosts report", () => {
    const mirrors: MirrorHealth[] = [
      { source: "anna", host: "*", state: "checking" },
      { source: "libgen", host: "*", state: "checking" },
    ];
    expect(formatHealthLine(mirrors)).toBe("AA …  ·  LG …");
  });

  it("shows mixed LibGen hosts", () => {
    const mirrors: MirrorHealth[] = [
      { source: "libgen", host: "libgen.li", state: "up" },
      { source: "libgen", host: "libgen.ee", state: "down", error: "ENOTFOUND" },
    ];
    expect(formatHealthLine(mirrors)).toBe("LG ✓ li  ✗ ee");
  });

  it("collapses a source to the majority failure", () => {
    const mirrors: MirrorHealth[] = [
      { source: "anna", host: "annas-archive.pk", state: "down", error: "DDoS-Guard challenge" },
      { source: "anna", host: "annas-archive.gd", state: "down", error: "DDoS-Guard challenge" },
      { source: "anna", host: "annas-archive.li", state: "down", error: "Unexpected search page" },
    ];
    expect(formatHealthLine(mirrors)).toBe("AA ✗ DDoS-Guard");
  });

  it("drops the source-level placeholder once a real host reports", () => {
    const start: MirrorHealth[] = [{ source: "anna", host: "*", state: "checking" }];
    const next = upsertMirror(start, {
      source: "anna",
      host: "annas-archive.pk",
      state: "down",
      error: "DDoS-Guard",
    });
    expect(next).toEqual([
      { source: "anna", host: "annas-archive.pk", state: "down", error: "DDoS-Guard" },
    ]);
  });
});
