import { describe, expect, it } from "vitest";
import { parseCliArgs } from "./args.js";

describe("parseCliArgs", () => {
  it("defaults to run", () => {
    expect(parseCliArgs([])).toEqual({ kind: "run", format: undefined, lang: undefined });
  });

  it("parses format and lang", () => {
    expect(parseCliArgs(["--format", "epub", "--lang", "english"])).toEqual({
      kind: "run",
      format: "epub",
      lang: "english",
    });
  });

  it("handles help", () => {
    expect(parseCliArgs(["--help"]).kind).toBe("help");
  });
});
