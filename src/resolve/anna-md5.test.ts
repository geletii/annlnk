import { describe, expect, it } from "vitest";
import { extractAnnaDownloadLinks, extractClassifiedLinks } from "./anna-md5.js";

const SAMPLE_HTML = `
  <a class="js-download-link" href="/fast_download/8336332bf5877e3adbfb60ac70720cd5/0/0">Fast Partner Server #1</a>
  <a class="js-download-link" href="/slow_download/8336332bf5877e3adbfb60ac70720cd5/0/4">Slow Partner Server #5</a>
  <a class="js-download-link" href="/ipfs_downloads/md5:8336332bf5877e3adbfb60ac70720cd5">IPFS</a>
  <a href="https://libgen.li/file.php?id=91232134">file</a>
  <a href="https://libgen.li/ads.php?md5=8336332bf5877e3adbfb60ac70720cd5">ads</a>
  <a class="js-download-link" href="https://libgen.pw/book/8336332bf5877e3adbfb60ac70720cd5">libgen.pw</a>
  <a href="ipfs://QmcopqpHoThMoSoXEm3uctSUgpCB2CKyCitH6LA9tBiWqm">ipfs cid</a>
  <a href="http://bookszlib.onion/md5/abc">skip onion</a>
  <a class="js-download-link" href="https://z-lib.gd/md5/abc">Z-Library</a>
`;

describe("extractClassifiedLinks", () => {
  it("classifies AA partner, libgen, and ipfs links", () => {
    const links = extractClassifiedLinks(SAMPLE_HTML, "annas-archive.pk");
    const byKind = (kind: string) => links.filter((l) => l.kind === kind).map((l) => l.url);

    expect(byKind("aa_fast_partner")[0]).toBe(
      "https://annas-archive.pk/fast_download/8336332bf5877e3adbfb60ac70720cd5/0/0",
    );
    expect(byKind("aa_slow_partner")[0]).toContain("/slow_download/");
    expect(byKind("aa_ipfs")[0]).toContain("/ipfs_downloads/md5:");
    expect(byKind("libgen_file")[0]).toBe("https://libgen.li/file.php?id=91232134");
    expect(byKind("libgen_ads")[0]).toContain("ads.php?md5=");
    expect(byKind("libgen_pw")[0]).toBe(
      "https://libgen.pw/book/8336332bf5877e3adbfb60ac70720cd5",
    );
    expect(byKind("ipfs_gateway").length).toBeGreaterThan(0);
    expect(links.some((l) => l.url.includes("z-lib"))).toBe(false);
    expect(links.some((l) => l.url.includes(".onion"))).toBe(false);
  });

  it("orders libgen.pw and partner fallbacks before libgen ads", () => {
    const links = extractClassifiedLinks(SAMPLE_HTML, "annas-archive.pk");
    const firstLibgenAds = links.findIndex((l) => l.kind === "libgen_ads");
    const firstPw = links.findIndex((l) => l.kind === "libgen_pw");
    const firstPartner = links.findIndex((l) =>
      ["aa_ipfs", "aa_slow_partner", "ipfs_gateway"].includes(l.kind),
    );
    expect(firstPw).toBeGreaterThanOrEqual(0);
    expect(firstPartner).toBeGreaterThanOrEqual(0);
    expect(firstPw).toBeLessThan(firstLibgenAds);
    expect(firstPartner).toBeLessThan(firstLibgenAds);
  });
});

describe("extractAnnaDownloadLinks", () => {
  it("pulls libgen file.php and ads.php links from AA md5 HTML", () => {
    const links = extractAnnaDownloadLinks(SAMPLE_HTML, "annas-archive.pk");
    expect(links).toContain("https://libgen.li/file.php?id=91232134");
    expect(links).toContain("https://libgen.li/ads.php?md5=8336332bf5877e3adbfb60ac70720cd5");
  });
});
