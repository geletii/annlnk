import { describe, expect, it } from "vitest";
import { searchBoxBorderLines, searchBoxWidth } from "./SearchBox.js";

describe("searchBoxWidth", () => {
  it("clamps to terminal width with padding", () => {
    expect(searchBoxWidth(80, 40)).toBe(36);
    expect(searchBoxWidth(20, 40)).toBe(28);
  });

  it("never exceeds preferred when terminal is wide", () => {
    expect(searchBoxWidth(48, 120)).toBe(48);
  });
});

describe("searchBoxBorderLines", () => {
  it("produces top and bottom lines matching box width", () => {
    const boxW = 40;
    const { top, bottom } = searchBoxBorderLines(boxW, " Search ");
    expect(top.length).toBe(boxW);
    expect(bottom.length).toBe(boxW);
    expect(top.startsWith("┌ Search ")).toBe(true);
    expect(bottom.startsWith("└")).toBe(true);
  });

  it("handles searching label with spinner glyph", () => {
    const boxW = 44;
    const { top } = searchBoxBorderLines(boxW, " Search ⠋ ");
    expect(top.length).toBe(boxW);
  });
});
