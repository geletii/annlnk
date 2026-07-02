import { describe, expect, it } from "vitest";
import { annaDetailUrl, getResolveAnnaMirrors } from "../config/config.js";

describe("getResolveAnnaMirrors", () => {
  it("always includes hardcoded pk/gd/li even when config has bad mirrors", () => {
    const hosts = getResolveAnnaMirrors({
      downloadDir: "",
      annaBaseUrl: "annas-archive.gl",
      libgenBaseUrl: "libgen.li",
      annaMirrors: ["annas-archive.gl", "annas-archive.org"],
    });
    expect(hosts[0]).toBe("annas-archive.gl");
    expect(hosts).toContain("annas-archive.pk");
    expect(hosts).toContain("annas-archive.gd");
    expect(hosts).toContain("annas-archive.li");
    expect(hosts).not.toContain("annas-archive.org");
  });

  it("builds AA detail URL when book only has libgen detail", () => {
    const url = annaDetailUrl(
      {
        downloadDir: "",
        annaBaseUrl: "annas-archive.pk",
        libgenBaseUrl: "libgen.li",
      },
      "abc123",
      "https://libgen.li/book/index.php?md5=abc123",
    );
    expect(url).toBe("https://annas-archive.pk/md5/abc123");
  });
});
