import { describe, expect, it } from "vitest";
import { bookQualityScore, mergeResults, sortResults } from "./merge.js";
import type { BookResult } from "./types.js";

function book(overrides: Partial<BookResult> & Pick<BookResult, "id" | "md5" | "title">): BookResult {
  return {
    author: "Author",
    format: "epub",
    sizeBytes: 0,
    sources: ["anna"],
    ...overrides,
  };
}

describe("mergeResults", () => {
  it("dedupes by md5 and merges sources", () => {
    const a = book({ id: "abc", md5: "abc", title: "Book", author: "A", sizeBytes: 100, sources: ["anna"] });
    const b = book({
      id: "abc",
      md5: "abc",
      title: "Book Long Title",
      author: "Unknown",
      sizeBytes: 200,
      sources: ["libgen"],
    });
    const merged = mergeResults([a, b]);
    expect(merged).toHaveLength(1);
    expect(merged[0].sources).toEqual(expect.arrayContaining(["anna", "libgen"]));
    expect(merged[0].sizeBytes).toBe(200);
  });
});

describe("bookQualityScore", () => {
  it("prefers real file sizes over stubs", () => {
    const real = book({ id: "1", md5: "1", title: "Real", sizeBytes: 2_500_000, sources: ["libgen"] });
    const stub = book({ id: "2", md5: "2", title: "Stub", sizeBytes: 2048, sources: ["anna"] });
    expect(bookQualityScore(real)).toBeGreaterThan(bookQualityScore(stub));
  });

  it("prefers multi-source entries", () => {
    const dual = book({
      id: "1",
      md5: "1",
      title: "Both",
      sizeBytes: 1_000_000,
      sources: ["anna", "libgen"],
    });
    const single = book({
      id: "2",
      md5: "2",
      title: "One",
      sizeBytes: 1_000_000,
      sources: ["anna"],
    });
    expect(bookQualityScore(dual)).toBeGreaterThan(bookQualityScore(single));
  });
});

describe("sortResults", () => {
  it("prefers matching format", () => {
    const items = [
      book({ id: "1", md5: "1", title: "B", format: "mobi", sizeBytes: 500_000 }),
      book({ id: "2", md5: "2", title: "A", format: "epub", sizeBytes: 500_000 }),
    ];
    expect(sortResults(items, "epub")[0].format).toBe("epub");
  });

  it("ranks full books above tiny stubs", () => {
    const items = [
      book({ id: "1", md5: "1", title: "Stub", sizeBytes: 1024, format: "unknown", sources: ["anna"] }),
      book({
        id: "2",
        md5: "2",
        title: "Real book",
        sizeBytes: 2_989_514,
        format: "pdf",
        sources: ["anna", "libgen"],
      }),
      book({ id: "3", md5: "3", title: "Empty", sizeBytes: 0, format: "epub", sources: ["anna"] }),
    ];
    const sorted = sortResults(items);
    expect(sorted[0].title).toBe("Real book");
    expect(sorted.at(-1)?.title).toBe("Stub");
  });

  it("puts unknown-size AA hits above tiny junk but below sized libgen hits", () => {
    const items = [
      book({ id: "1", md5: "1", title: "Tiny", sizeBytes: 4096, sources: ["anna"] }),
      book({ id: "2", md5: "2", title: "Unknown size", sizeBytes: 0, sources: ["anna"] }),
      book({ id: "3", md5: "3", title: "Sized", sizeBytes: 800_000, sources: ["libgen"] }),
    ];
    const sorted = sortResults(items);
    expect(sorted.map((b) => b.title)).toEqual(["Sized", "Unknown size", "Tiny"]);
  });
});
