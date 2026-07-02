import type { BookResult } from "./types.js";

/** Below this size, a "book" is almost certainly metadata or a stub. */
const SUSPICIOUS_MAX_BYTES = 32_768;

export function bookQualityScore(book: BookResult, preferredFormat?: string): number {
  let score = 0;
  const size = book.sizeBytes;

  if (size >= 2_000_000) score += 60;
  else if (size >= 500_000) score += 50;
  else if (size >= 100_000) score += 40;
  else if (size >= SUSPICIOUS_MAX_BYTES) score += 25;
  else if (size > 0) score -= 40;
  else score -= 5;

  if (book.sources.includes("libgen") && size >= SUSPICIOUS_MAX_BYTES) score += 30;
  else if (book.sources.includes("libgen") && size > 0) score += 15;
  if (book.sources.includes("anna")) score += 10;
  if (book.sources.length > 1) score += 20;

  if (book.format !== "unknown") score += 12;
  else score -= 8;

  if (book.author !== "Unknown") score += 6;
  if (book.language) score += 4;
  if (book.year) score += 2;
  if (book.detailUrl) score += 2;

  const fmt = preferredFormat?.toLowerCase();
  if (fmt && book.format === fmt) score += 25;

  return score;
}

export function mergeResults(incoming: BookResult[]): BookResult[] {
  const byMd5 = new Map<string, BookResult>();

  for (const book of incoming) {
    const key = book.md5.toLowerCase();
    const existing = byMd5.get(key);
    if (!existing) {
      byMd5.set(key, { ...book, sources: [...book.sources] });
      continue;
    }
    const sources = new Set([...existing.sources, ...book.sources]);
    byMd5.set(key, {
      ...existing,
      title: existing.title.length >= book.title.length ? existing.title : book.title,
      author: existing.author !== "Unknown" ? existing.author : book.author,
      format: existing.format !== "unknown" ? existing.format : book.format,
      sizeBytes: Math.max(existing.sizeBytes, book.sizeBytes),
      language: existing.language ?? book.language,
      year: existing.year ?? book.year,
      detailUrl: existing.detailUrl ?? book.detailUrl,
      sources: [...sources],
    });
  }

  return [...byMd5.values()];
}

export function sortResults(results: BookResult[], preferredFormat?: string): BookResult[] {
  return [...results].sort((a, b) => {
    const byQuality = bookQualityScore(b, preferredFormat) - bookQualityScore(a, preferredFormat);
    if (byQuality !== 0) return byQuality;

    if (b.sizeBytes !== a.sizeBytes) return b.sizeBytes - a.sizeBytes;
    if (b.sources.length !== a.sources.length) return b.sources.length - a.sources.length;

    return a.title.localeCompare(b.title);
  });
}
