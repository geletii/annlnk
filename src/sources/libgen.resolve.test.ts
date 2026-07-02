import { describe, expect, it } from "vitest";
import { parseLibgenGetUrl } from "./libgen.js";

describe("resolveLibgenDownload trust model", () => {
  it("parses get.php with key from ads HTML", () => {
    const html = `
      <a href="get.php?md5=27ef11c0c6cadc87941099f5b8c6177a&key=22Q6Q68SGW604U8Q">GET</a>
    `;
    const url = parseLibgenGetUrl(html, "libgen.li", "27ef11c0c6cadc87941099f5b8c6177a");
    expect(url).toContain("get.php");
    expect(url).toContain("key=22Q6Q68SGW604U8Q");
  });
});
