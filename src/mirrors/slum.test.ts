import { describe, expect, it } from "vitest";
import {
  DEFAULT_ANNA_MIRRORS,
  parseLibgenMirrorsFromHtml,
  parseMirrorRegistry,
  parseAnnaMirrorsFromHtml,
  rankAnnaMirrors,
} from "./slum.js";

describe("parseAnnaMirrorsFromHtml", () => {
  it("extracts mirror hosts from FAQ HTML", () => {
    const html = `
      <a href="https://annas-archive.pk">pk</a>
      <a href="https://annas-archive.gd">gd</a>
      <a href="https://annas-archive.gl">gl</a>
      <a href="https://annas-archive.li">li</a>
    `;
    const hosts = parseAnnaMirrorsFromHtml(html);
    expect(hosts).toContain("annas-archive.pk");
    expect(hosts).toContain("annas-archive.gd");
    expect(hosts).toContain("annas-archive.gl");
    expect(hosts).toContain("annas-archive.li");
  });

  it("dedupes repeated hosts", () => {
    const html = "annas-archive.pk annas-archive.pk annas-archive.gd";
    expect(parseAnnaMirrorsFromHtml(html)).toEqual([
      "annas-archive.pk",
      "annas-archive.gd",
    ]);
  });
});

describe("remote mirror registry", () => {
  it("accepts only source-shaped hostnames", () => {
    expect(
      parseMirrorRegistry(
        JSON.stringify({
          anna: ["https://annas-archive.gd", "evil.example"],
          libgen: ["libgen.li", "attacker.example"],
        }),
      ),
    ).toEqual({
      anna: ["annas-archive.gd"],
      libgen: ["libgen.li"],
    });
  });

  it("extracts LibGen hosts from monitor HTML", () => {
    expect(
      parseLibgenMirrorsFromHtml("libgen.li libgen.bz unrelated.example"),
    ).toEqual(["libgen.li", "libgen.bz"]);
  });
});

describe("rankAnnaMirrors", () => {
  it("returns defaults when all probes fail", async () => {
    const ranked = await rankAnnaMirrors(["invalid.invalid"]);
    expect(ranked).toEqual(["invalid.invalid"]);
  });

  it("falls back to default list shape", () => {
    expect(DEFAULT_ANNA_MIRRORS.length).toBeGreaterThanOrEqual(3);
  });
});
