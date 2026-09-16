import { describe, expect, it } from "vitest";
import { annaDetailUrl, getResolveAnnaMirrors } from "../config/config.js";

describe("getResolveAnnaMirrors", () => {
  it("uses discovered mirrors before built-in fallbacks", () => {
    const hosts = getResolveAnnaMirrors({
      downloadDir: "",
      annaBaseUrl: "annas-archive.gl",
      libgenBaseUrl: "libgen.li",
      annaMirrors: ["annas-archive.gl", "annas-archive.org"],
    });
    expect(hosts[0]).toBe("annas-archive.gl");
    expect(hosts).toContain("annas-archive.org");
    expect(hosts).toContain("annas-archive.pk");
    expect(hosts).toContain("annas-archive.gd");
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
