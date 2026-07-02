import { describe, expect, it } from "vitest";
import { parseLibgenGetUrl } from "./libgen.js";

describe("libgen download parser", () => {
  it("extracts get.php link from ads page HTML", () => {
    const html = `
      <html><body>
        <a href="setlang.php?md5=abc123">RU</a>
        <a href="get.php?md5=27ef11c0c6cadc87941099f5b8c6177a&key=22Q6Q68SGW604U8Q">GET</a>
      </body></html>
    `;
    const url = parseLibgenGetUrl(html, "libgen.li", "27ef11c0c6cadc87941099f5b8c6177a");
    expect(url).toBe(
      "https://libgen.li/get.php?md5=27ef11c0c6cadc87941099f5b8c6177a&key=22Q6Q68SGW604U8Q",
    );
  });
});
