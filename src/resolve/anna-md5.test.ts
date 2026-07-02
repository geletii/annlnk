import { describe, expect, it } from "vitest";
import { extractAnnaDownloadLinks } from "../resolve/anna-md5.js";

describe("extractAnnaDownloadLinks", () => {
  it("pulls libgen file.php and ads.php links from AA md5 HTML", () => {
    const html = `
      <a href="https://libgen.li/file.php?id=91232134">file</a>
      <a href="https://libgen.li/ads.php?md5=8336332bf5877e3adbfb60ac70720cd5">ads</a>
      <a href="http://bookszlib.onion/md5/abc">skip onion</a>
    `;
    const links = extractAnnaDownloadLinks(html, "annas-archive.pk");
    expect(links).toContain("https://libgen.li/file.php?id=91232134");
    expect(links).toContain("https://libgen.li/ads.php?md5=8336332bf5877e3adbfb60ac70720cd5");
    expect(links.some((l) => l.includes(".onion"))).toBe(false);
  });
});
