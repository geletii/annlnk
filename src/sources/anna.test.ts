import { describe, expect, it } from "vitest";
import { parseAnnaResults } from "./anna.js";
import { parseSize } from "../util/format.js";

describe("anna HTML parser", () => {
  it("extracts md5 links from search HTML", () => {
    const html = `
      <div>
        <a href="/md5/8336332bf5877e3adbfb60ac70720cd5">Clean Code</a>
        <span>Author: Robert Martin · PDF · 5.2MB</span>
      </div>
    `;
    const results = parseAnnaResults(html, "annas-archive.pk");
    expect(results).toHaveLength(1);
    expect(results[0].md5).toBe("8336332bf5877e3adbfb60ac70720cd5");
    expect(results[0].title).toBe("Clean Code");
    expect(results[0].author).toBe("Robert Martin");
  });

  it("skips cover image link and uses title link for same md5", () => {
    const html = `
      <div>
        <a href="/md5/27ef11c0c6cadc87941099f5b8c6177a"><img alt="cover"></a>
        <a href="/md5/27ef11c0c6cadc87941099f5b8c6177a">The Psychology of Money</a>
      </div>
    `;
    const results = parseAnnaResults(html, "annas-archive.pk");
    expect(results).toHaveLength(1);
    expect(results[0].title).toBe("The Psychology of Money");
  });

  it("unwraps below-the-fold results hidden in HTML comments", () => {
    const html = `
      <div>
        <a href="/md5/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa">Visible Book</a>
      </div>
      <div class="js-scroll-hidden">
        <!--
          <a href="/md5/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb">Hidden Book</a>
        -->
      </div>
    `;
    const results = parseAnnaResults(html, "annas-archive.pk");
    expect(results.map((r) => r.title)).toEqual(["Visible Book", "Hidden Book"]);
  });

  it("ignores DDoS-Guard challenge pages", () => {
    const html = `<!doctype html><html><head><title>DDoS-Guard</title></head><body>challenge</body></html>`;
    expect(parseAnnaResults(html, "annas-archive.pk")).toEqual([]);
  });

  it("parses sizes", () => {
    expect(parseSize("5.2MB")).toBeGreaterThan(5_000_000);
  });
});
