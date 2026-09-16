import * as cheerio from "cheerio";
import { DEFAULT_ANNA_MIRRORS } from "../mirrors/slum.js";
import { fetchAnnaText } from "../mirrors/anna-fetch.js";
import { cleanText, parseSize } from "../util/format.js";
import { emitMirror } from "./health.js";
import type { BookResult, SearchOptions, SearchSource } from "./types.js";

function annaUrl(host: string, path: string): string {
  const base = host.replace(/^https?:\/\//, "");
  return `https://${base}${path}`;
}

/** AA hides below-the-fold cards in HTML comments until JS uncomments them. */
function unwrapHtmlComments(html: string): string {
  return html.replace(/<!--([\s\S]*?)-->/g, "$1");
}

export function parseAnnaResults(html: string, host: string): BookResult[] {
  if (/<title>\s*DDoS-Guard\s*<\/title>/i.test(html)) return [];
  const $ = cheerio.load(unwrapHtmlComments(html));
  const results: BookResult[] = [];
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

    const authorAnchor = container
      .find('a[href^="/search?q="]')
      .filter((__, a) => $(a).find('[class*="mdi--user-edit"]').length > 0)
      .first();
    const author = authorAnchor.length
      ? cleanText(authorAnchor.text())
      : (() => {
          const authorMatch = container.text().match(/Author[s]?:\s*([^·\n]+)/i);
          return authorMatch ? cleanText(authorMatch[1]) : "Unknown";
        })();

    const text = container.text();
    const extMatch = text.match(/\b(pdf|epub|mobi|azw3|djvu|cbz|cbr)\b/i);
    const format = extMatch ? extMatch[1].toLowerCase() : "unknown";

    // Require KB/MB/GB/TB and a non-word lookbehind so we don't match byte-like
    // fragments inside the md5/filename (e.g. "…1f36bf…" → "36b").
    const sizeMatch = text.match(/(?<![\w.])(\d+(?:\.\d+)?)\s*(TB|GB|MB|KB)\b/i);
    const sizeBytes = sizeMatch ? parseSize(`${sizeMatch[1]}${sizeMatch[2]}`) : 0;

    const langMatch = text.match(/Language:\s*(\w+)/i);

    results.push({
      id: md5,
      md5,
      title,
      author,
      format,
      sizeBytes,
      language: langMatch?.[1],
      sources: ["anna"],
      detailUrl: annaUrl(host, `/md5/${md5}`),
    });
  });

  return results;
}

function annaMirrors(opts: SearchOptions): string[] {
  const primary = (opts.annaBaseUrl ?? "annas-archive.pk").replace(/^https?:\/\//, "");
  const pool = opts.annaMirrors?.length ? opts.annaMirrors : DEFAULT_ANNA_MIRRORS;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const host of [primary, ...pool]) {
    const h = host.replace(/^https?:\/\//, "");
    if (!seen.has(h)) {
      seen.add(h);
      out.push(h);
    }
  }
  return out;
}

export async function searchAnna(
  query: string,
  opts: SearchOptions = {},
): Promise<BookResult[]> {
  const limit = opts.limit ?? 25;
  const errors: string[] = [];
  let sawValidPage = false;

  emitMirror(opts, { source: "anna", host: "*", state: "checking" });

  for (const mirror of annaMirrors(opts)) {
    try {
      const url = annaUrl(mirror, `/search?q=${encodeURIComponent(query)}`);
      const html = await fetchAnnaText(url);
      if (/<title>\s*DDoS-Guard\s*<\/title>/i.test(html)) {
        throw new Error(`DDoS-Guard challenge on ${mirror}`);
      }
      let results = parseAnnaResults(html, mirror);
      if (opts.format) {
        const f = opts.format.toLowerCase();
        results = results.filter((r) => r.format === f);
      }
      if (opts.lang) {
        const l = opts.lang.toLowerCase();
        results = results.filter(
          (r) => !r.language || r.language.toLowerCase().includes(l),
        );
      }
      if (results.length === 0 && !/\/md5\/|aarecord|js-scroll-hidden/i.test(html)) {
        throw new Error(`Unexpected search page on ${mirror}`);
      }
      sawValidPage = true;
      emitMirror(opts, { source: "anna", host: mirror, state: "up" });
      if (results.length > 0) return results.slice(0, limit);
    } catch (err) {
      let msg = err instanceof Error ? err.message : String(err);
      if (/HTTP 403/i.test(msg)) msg = `DDoS-Guard challenge on ${mirror}`;
      emitMirror(opts, { source: "anna", host: mirror, state: "down", error: msg });
      errors.push(msg);
    }
  }
  if (sawValidPage) return [];
  throw new Error(errors.at(-1) ?? "All Anna's Archive mirrors failed");
}

export const annaSource: SearchSource = {
  id: "anna",
  label: "Anna's Archive",
  search: searchAnna,
};
