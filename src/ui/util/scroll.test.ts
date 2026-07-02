import { describe, expect, it } from "vitest";
import { listScrollOffset } from "./scroll.js";

describe("listScrollOffset", () => {
  it("returns 0 when list fits in viewport", () => {
    expect(listScrollOffset(5, 10, 8)).toBe(0);
  });

  it("scrolls down as selection moves past viewport", () => {
    expect(listScrollOffset(12, 5, 20)).toBe(8);
  });

  it("clamps at end of list", () => {
    expect(listScrollOffset(19, 5, 20)).toBe(15);
  });
});
