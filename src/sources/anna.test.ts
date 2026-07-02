import { describe, expect, it } from "vitest";
import * as cheerio from "cheerio";
import { cleanText, parseSize } from "../util/format.js";

function parseAnnaResults(html: string): Array<{ md5: string; title: string; author: string }> {
  const $ = cheerio.load(html);
  const results: Array<{ md5: string; title: string; author: string }> = [];
  const seen = new Set<string>();

  $('a[href*="/md5/"]').each((_, el) => {
    const href = $(el).attr("href") ?? "";
    const md5Match = href.match(/\/md5\/([a-f0-9]{32})/i);
    if (!md5Match) return;
    const md5 = md5Match[1].toLowerCase();
    if (seen.has(md5)) return;

    const container = $(el).closest("div, li, tr, article").first();
    let title = cleanText($(el).text());
    if (!title || title.length < 2) {
      title = cleanText(
        container
          .find(`a[href="/md5/${md5}"], a[href*="/md5/${md5}"]`)
          .toArray()
          .map((node) => cleanText($(node).text()))
          .sort((a, b) => b.length - a.length)[0] ?? "",
      );
    }
    if (!title || title.length < 2) return;

    seen.add(md5);
    results.push({ md5, title, author: "Unknown" });
  });

  return results;
}

describe("anna HTML parser", () => {
  it("extracts md5 links from search HTML", () => {
    const html = `
      <div>
        <a href="/md5/8336332bf5877e3adbfb60ac70720cd5">Clean Code</a>
        <span>Author: Robert Martin · PDF · 5.2MB</span>
      </div>
    `;
    const results = parseAnnaResults(html);
    expect(results).toHaveLength(1);
    expect(results[0].md5).toBe("8336332bf5877e3adbfb60ac70720cd5");
    expect(results[0].title).toBe("Clean Code");
  });

  it("skips cover image link and uses title link for same md5", () => {
    const html = `
      <div>
        <a href="/md5/27ef11c0c6cadc87941099f5b8c6177a"><img alt="cover"></a>
        <a href="/md5/27ef11c0c6cadc87941099f5b8c6177a">The Psychology of Money</a>
      </div>
    `;
    const results = parseAnnaResults(html);
    expect(results).toHaveLength(1);
    expect(results[0].title).toBe("The Psychology of Money");
  });

  it("parses sizes", () => {
    expect(parseSize("5.2MB")).toBeGreaterThan(5_000_000);
  });
});
