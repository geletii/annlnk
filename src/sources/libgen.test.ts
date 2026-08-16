import { describe, expect, it } from "vitest";
import { parseLibgenGetUrl, parseLibgenSearchHtml } from "./libgen.js";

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

describe("libgen search HTML parser", () => {
  const html = `
    <table>
      <tr>
        <td>
          <b>Oracle clean code collection</b><br>
          <a href="edition.php?id=146584490">Clean Code / Clean coder two books</a>
        </td>
        <td>Robert c Martin</td>
        <td>Prentice Hall</td>
        <td><nobr>2022</nobr></td>
        <td>English</td>
        <td>1352</td>
        <td><nobr><a href="/file.php?id=102864044">10 MB</a></nobr></td>
        <td>pdf</td>
        <td>
          <a href="/ads.php?md5=d3848357ae109884a140c7b3662e0e30">1</a>
          <a href="https://libgen.pw/book/d3848357ae109884a140c7b3662e0e30">4</a>
        </td>
      </tr>
      <tr>
        <td><a href="edition.php?id=2">Clean Code Cookbook</a></td>
        <td><a href="author.php?id=509755">Contieri, Maximiliano (Author)</a></td>
        <td>O'Reilly Media</td>
        <td>2023</td>
        <td>English</td>
        <td>431</td>
        <td>4 MB</td>
        <td>epub</td>
        <td><a href="/ads.php?md5=976993b85e921f0e0d0f57424e29416f">1</a></td>
      </tr>
    </table>
  `;

  it("extracts title, author, format, size, and md5 from result rows", () => {
    const results = parseLibgenSearchHtml(html, "libgen.li");
    expect(results).toHaveLength(2);
    expect(results[0]).toMatchObject({
      md5: "d3848357ae109884a140c7b3662e0e30",
      title: "Clean Code / Clean coder two books",
      author: "Robert c Martin",
      format: "pdf",
      language: "English",
      year: 2022,
    });
    expect(results[0].sizeBytes).toBeGreaterThan(9_000_000);
    expect(results[0].detailUrl).toBe(
      "https://libgen.li/ads.php?md5=d3848357ae109884a140c7b3662e0e30",
    );
    expect(results[1].title).toBe("Clean Code Cookbook");
    expect(results[1].format).toBe("epub");
    expect(results[1].author).toContain("Contieri");
  });

  it("dedupes the same md5 when a row lists several mirror links", () => {
    const dup = `
      <table><tr>
        <td><a href="edition.php?id=1">Same Book</a></td>
        <td>Author</td>
        <td>Pub</td>
        <td>2020</td>
        <td>English</td>
        <td>1</td>
        <td>1 MB</td>
        <td>pdf</td>
        <td>
          <a href="/ads.php?md5=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa">1</a>
          <a href="/ads.php?md5=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa">2</a>
        </td>
      </tr></table>
    `;
    expect(parseLibgenSearchHtml(dup, "libgen.li")).toHaveLength(1);
  });
});
