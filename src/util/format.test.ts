import { describe, expect, it } from "vitest";
import { formatBytes, formatEta, sanitizeFilename, truncate } from "./format.js";

describe("format utils", () => {
  it("formats bytes", () => {
    expect(formatBytes(1024)).toBe("1.0KB");
  });

  it("truncates long strings", () => {
    expect(truncate("hello world", 8)).toBe("hello w…");
  });

  it("sanitizes filenames", () => {
    expect(sanitizeFilename('bad/name:test')).toBe("bad_name_test");
  });

  it("formats eta", () => {
    expect(formatEta(90)).toBe("1m 30s");
  });
});
