import * as cheerio from "cheerio";
import { fetchJson, fetchText, cleanText } from "../util/format.js";
import type { BookResult, SearchOptions, SearchSource } from "./types.js";

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

interface LibgenJsonRow {
  id?: string;
  title?: string;
  author?: string;
  md5?: string;
  extension?: string;
  filesize?: string;
  language?: string;
  year?: string;
}

/** Fallback LibGen hosts — verified json.php + ads.php (avoid dead is/rs/st). */
export const LIBGEN_MIRRORS = ["libgen.la", "libgen.vg", "libgen.bz", "libgen.gl", "libgen.ee"];

const LIBGEN_MIRROR_TIMEOUT_MS = 12_000;
const DEFAULT_FETCH_TIMEOUT_MS = 20_000;
const DEFAULT_VERIFY_TIMEOUT_MS = 15_000;

function absoluteLibgenUrl(host: string, href: string): string {
  if (href.startsWith("http")) return href;
  const h = host.replace(/^https?:\/\//, "");
  return `https://${h}${href.startsWith("/") ? href : `/${href}`}`;
}

function libgenMirrors(opts: SearchOptions): string[] {
  const primary = (opts.libgenBaseUrl ?? "libgen.li").replace(/^https?:\/\//, "");
  const seen = new Set<string>();
  const out: string[] = [];
  for (const host of [primary, ...LIBGEN_MIRRORS]) {
    const h = host.replace(/^https?:\/\//, "");
    if (!seen.has(h)) {
      seen.add(h);
      out.push(h);
    }
  }
  return out;
}

export function libgenDownloadUrl(md5: string, host?: string): string {
  const h = (host ?? "libgen.li").replace(/^https?:\/\//, "");
  return `https://${h}/ads.php?md5=${md5}`;
}

export function parseLibgenGetUrl(html: string, host: string, md5: string): string | null {
  const $ = cheerio.load(html);
  let getHref: string | undefined;

  $('a[href*="get.php"]').each((_, el) => {
    const href = $(el).attr("href") ?? "";
    if (href.includes("md5=") && href.toLowerCase().includes(md5.toLowerCase())) {
      getHref = href;
    }
  });

  if (!getHref) {
    const match = html.match(/href=["']([^"']*get\.php\?[^"']*md5=[^"']+)["']/i);
    getHref = match?.[1];
  }

  return getHref ? absoluteLibgenUrl(host, getHref) : null;
}

export async function verifyDownloadUrl(
  url: string,
  referer: string,
  timeoutMs = DEFAULT_VERIFY_TIMEOUT_MS,
  extraHeaders: Record<string, string> = {},
): Promise<string | null> {
  const headers = { "User-Agent": UA, Referer: referer, ...extraHeaders };

  const rejectHtmlStub = (contentType: string, contentLength: number): boolean => {
    // A real book file is never served as HTML. Some partner/landing pages (e.g.
    // randombook.org/book/<md5>) return text/html with no content-length, which
    // previously slipped through and produced garbage "successful" downloads.
    if (contentType.includes("text/html")) return true;
    if (contentLength > 0 && contentLength < 32_768) return true;
    return false;
  };

  try {
    const head = await fetch(url, {
      method: "HEAD",
      redirect: "follow",
      headers,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (head.ok) {
      const contentType = (head.headers.get("content-type") ?? "").toLowerCase();
      const contentLength = parseInt(head.headers.get("content-length") ?? "0", 10);
      if (!rejectHtmlStub(contentType, contentLength)) {
        return head.url || url;
      }
    }
  } catch {
    // CDN mirrors often block HEAD — fall through to ranged GET
  }

  try {
    const res = await fetch(url, {
      headers: { ...headers, Range: "bytes=0-63" },
      redirect: "follow",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok && res.status !== 206) return null;

    const contentType = (res.headers.get("content-type") ?? "").toLowerCase();
    const contentLength = parseInt(res.headers.get("content-length") ?? "0", 10);
    if (rejectHtmlStub(contentType, contentLength)) return null;

    if (contentType.includes("text/html")) {
      const buf = new Uint8Array(await res.arrayBuffer());
      const prefix = new TextDecoder().decode(buf).trimStart();
      if (prefix.startsWith("<!") || prefix.toLowerCase().startsWith("<!doctype")) {
        return null;
      }
    }

    return res.url || url;
  } catch {
    return null;
  }
}

export interface LibgenResolveOptions {
  fetchTimeoutMs?: number;
  verifyTimeoutMs?: number;
}

export async function resolveLibgenDownload(
  md5: string,
  host?: string,
  opts: LibgenResolveOptions = {},
): Promise<{ url: string; referer: string } | null> {
  const h = (host ?? "libgen.li").replace(/^https?:\/\//, "");
  const adsUrl = libgenDownloadUrl(md5, h);
  const fetchTimeout = opts.fetchTimeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS;
  const verifyTimeout = opts.verifyTimeoutMs ?? DEFAULT_VERIFY_TIMEOUT_MS;

  try {
    const html = await fetchText(adsUrl, { signal: AbortSignal.timeout(fetchTimeout) });
    const getUrl = parseLibgenGetUrl(html, h, md5);
    if (!getUrl) return null;

    const verified = await verifyDownloadUrl(getUrl, adsUrl, verifyTimeout);
    return { url: verified ?? getUrl, referer: adsUrl };
  } catch {
    return null;
  }
}

export async function tryLibgenMirrorsSequential(
  md5: string,
  hosts: string[],
  opts: LibgenResolveOptions = {},
): Promise<{ url: string; referer: string } | null> {
  const unique = [
    ...new Set(hosts.map((host) => host.replace(/^https?:\/\//, "")).filter(Boolean)),
  ];
  for (const host of unique) {
    const result = await resolveLibgenDownload(md5, host, opts);
    if (result) return result;
  }
  return null;
}

export async function tryLibgenMirrorsParallel(
  md5: string,
  hosts: string[],
  opts: LibgenResolveOptions = {},
): Promise<{ url: string; referer: string } | null> {
  const unique = [
    ...new Set(hosts.map((host) => host.replace(/^https?:\/\//, "")).filter(Boolean)),
  ];
  if (!unique.length) return null;

  return new Promise((resolve) => {
    let pending = unique.length;
    let settled = false;

    for (const host of unique) {
      void resolveLibgenDownload(md5, host, opts).then((result) => {
        if (settled) return;
        if (result) {
          settled = true;
          resolve(result);
          return;
        }
        pending -= 1;
        if (pending === 0) resolve(null);
      });
    }
  });
}

export async function probeLibgenDownload(
  md5: string,
  host?: string,
): Promise<string | null> {
  const resolved = await resolveLibgenDownload(md5, host);
  return resolved?.url ?? null;
}

export async function searchLibgen(
  query: string,
  opts: SearchOptions = {},
): Promise<BookResult[]> {
  const limit = opts.limit ?? 25;
  const hosts = libgenMirrors(opts);
  if (!hosts.length) return [];

  return new Promise((resolve) => {
    let pending = hosts.length;
    let settled = false;

    for (const host of hosts) {
      void searchLibgenHost(host, query, opts, limit)
        .then((results) => {
          if (settled) return;
          if (results.length > 0) {
            settled = true;
            resolve(results);
            return;
          }
          pending -= 1;
          if (pending === 0) resolve([]);
        })
        .catch(() => {
          if (settled) return;
          pending -= 1;
          if (pending === 0) resolve([]);
        });
    }
  });
}

async function searchLibgenHost(
  host: string,
  query: string,
  opts: SearchOptions,
  limit: number,
): Promise<BookResult[]> {
  const fields = "id,title,author,md5,extension,filesize,language,year";
  const url = `https://${host}/json.php?fields=${fields}&search=${encodeURIComponent(query)}`;
  const rows = await fetchJson<LibgenJsonRow[]>(url, {
    signal: AbortSignal.timeout(LIBGEN_MIRROR_TIMEOUT_MS),
  });
  if (!Array.isArray(rows)) return [];

  let results: BookResult[] = rows
    .filter((r) => r.md5 && r.title)
    .map((r) => ({
      id: r.md5!.toLowerCase(),
      md5: r.md5!.toLowerCase(),
      title: cleanText(r.title ?? ""),
      author: cleanText(r.author ?? "Unknown"),
      format: (r.extension ?? "unknown").toLowerCase(),
      sizeBytes: parseInt(r.filesize ?? "0", 10) || 0,
      language: r.language,
      year: r.year ? parseInt(r.year, 10) : undefined,
      sources: ["libgen" as const],
      detailUrl: `https://${host}/book/index.php?md5=${r.md5}`,
    }));

  if (opts.format) {
    const f = opts.format.toLowerCase();
    results = results.filter((r) => r.format === f);
  }
  if (opts.lang) {
    const l = opts.lang.toLowerCase();
    results = results.filter((r) => !r.language || r.language.toLowerCase().includes(l));
  }

  return results.slice(0, limit);
}

export const libgenSource: SearchSource = {
  id: "libgen",
  label: "LibGen",
  search: searchLibgen,
};
