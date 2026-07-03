import * as cheerio from "cheerio";
import { fetchText } from "../util/format.js";
import {
  libgenDownloadUrl,
  parseLibgenGetUrl,
  verifyDownloadUrl,
} from "../sources/libgen.js";

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const PROBE_TIMEOUT_MS = 4_000;
const PAGE_TIMEOUT_MS = 10_000;

export type DownloadLinkKind =
  | "libgen_pw"
  | "libgen_ads"
  | "libgen_file"
  | "aa_fast_partner"
  | "aa_slow_partner"
  | "aa_ipfs"
  | "ipfs_gateway"
  | "partner"
  | "magnet";

export interface ClassifiedLink {
  url: string;
  kind: DownloadLinkKind;
}

const KIND_RANK: Record<DownloadLinkKind, number> = {
  libgen_pw: 0,
  aa_ipfs: 1,
  ipfs_gateway: 2,
  aa_slow_partner: 3,
  aa_fast_partner: 4,
  partner: 5,
  libgen_file: 6,
  libgen_ads: 7,
  magnet: 12,
};

function absolutize(href: string, aaHost: string): string {
  const trimmed = href.split('"')[0].split("<")[0].trim();
  if (!trimmed || /\.onion/i.test(trimmed)) return "";
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) return trimmed;
  if (trimmed.startsWith("ipfs://")) return trimmed;
  const host = aaHost.replace(/^https?:\/\//, "");
  return `https://${host}${trimmed.startsWith("/") ? trimmed : `/${trimmed}`}`;
}

function classifyHref(href: string): DownloadLinkKind | null {
  if (/magnet:\?/i.test(href)) return "magnet";
  if (/ipfs:\/\//i.test(href)) return "ipfs_gateway";
  if (/\/ipfs_downloads\//i.test(href)) return "aa_ipfs";
  if (/\/fast_download\//i.test(href)) return "aa_fast_partner";
  if (/\/slow_download\//i.test(href)) return "aa_slow_partner";
  if (/ads\.php\?md5=/i.test(href)) return "libgen_ads";
  if (/file\.php\?id=/i.test(href)) return "libgen_file";
  if (/libgen\.(li|la|vg|bz|gl|ee|is|rs|st)/i.test(href)) return "libgen_ads";
  if (/libgen\.pw/i.test(href)) return "libgen_pw";
  if (/libgen\.fun/i.test(href)) return "partner";
  if (/z-lib|zlibrary|1lib/i.test(href)) return null;
  if (/annas-archive/i.test(href) && /\/md5\//i.test(href)) return null;
  if (/^https?:\/\//i.test(href)) return "partner";
  return null;
}

export function extractClassifiedLinks(html: string, aaHost: string): ClassifiedLink[] {
  const $ = cheerio.load(html);
  const links = new Map<string, DownloadLinkKind>();

  const add = (href: string, kind?: DownloadLinkKind | null) => {
    const url = absolutize(href, aaHost);
    if (!url) return;
    const resolvedKind = kind ?? classifyHref(url);
    if (!resolvedKind) return;
    const existing = links.get(url);
    if (!existing || KIND_RANK[resolvedKind] < KIND_RANK[existing]) {
      links.set(url, resolvedKind);
    }
  };

  $("a.js-download-link").each((_, el) => {
    add($(el).attr("href") ?? "");
  });

  $('a[href*="file.php"], a[href*="ads.php"]').each((_, el) => {
    add($(el).attr("href") ?? "");
  });

  const patterns = [
    /https?:\/\/[^\s"'<>]+(?:file\.php\?id=\d+|ads\.php\?md5=[a-f0-9]{32})/gi,
    /ipfs:\/\/[a-z0-9]+/gi,
    /\/fast_download\/[a-f0-9]{32}\/[^"'\s<>]+/gi,
    /\/slow_download\/[a-f0-9]{32}\/[^"'\s<>]+/gi,
    /\/ipfs_downloads\/md5:[a-f0-9]{32}/gi,
  ];
  for (const re of patterns) {
    let m: RegExpExecArray | null;
    while ((m = re.exec(html))) add(m[0]);
  }

  const out: ClassifiedLink[] = [];
  for (const [url, kind] of links) {
    if (kind === "ipfs_gateway") {
      out.push({ url, kind });
      for (const gateway of ipfsGatewayUrls(url)) {
        out.push({ url: gateway, kind: "ipfs_gateway" });
      }
      continue;
    }
    out.push({ url, kind });
  }

  return out.sort((a, b) => KIND_RANK[a.kind] - KIND_RANK[b.kind]);
}

/** @deprecated Use extractClassifiedLinks */
export function extractAnnaDownloadLinks(html: string, aaHost: string): string[] {
  return extractClassifiedLinks(html, aaHost).map((l) => l.url);
}

function ipfsGatewayUrls(ipfsUrl: string): string[] {
  if (!ipfsUrl.startsWith("ipfs://")) return [];
  const path = ipfsUrl.slice(7);
  const cid = path.split("/")[0];
  if (!cid) return [];
  const suffix = path.slice(cid.length);
  return [
    `https://dweb.link/ipfs/${cid}${suffix}`,
    `https://w3s.link/ipfs/${cid}${suffix}`,
    `https://nftstorage.link/ipfs/${cid}${suffix}`,
    `https://ipfs.io/ipfs/${cid}${suffix}`,
    `https://cloudflare-ipfs.com/ipfs/${cid}${suffix}`,
    `https://cf-ipfs.com/ipfs/${cid}${suffix}`,
    `https://gateway.pinata.cloud/ipfs/${cid}${suffix}`,
    `https://4everland.io/ipfs/${cid}${suffix}`,
  ];
}

function cookieHeaderFromResponse(res: Response): string {
  const setCookies = res.headers.getSetCookie?.() ?? [];
  return setCookies.map((c) => c.split(";")[0]).filter(Boolean).join("; ");
}

function probeHeaders(referer: string, cookieHeader?: string): Record<string, string> {
  return {
    "User-Agent": UA,
    Referer: referer,
    Accept: "*/*",
    ...(cookieHeader ? { Cookie: cookieHeader } : {}),
  };
}

function slowPartnerServer(url: string): number {
  const m = url.match(/\/slow_download\/[a-f0-9]{32}\/0\/(\d+)/i);
  return m ? parseInt(m[1], 10) : -1;
}

export async function fetchAaMd5Page(
  md5: string,
  aaMirrors: string[],
  detailUrl?: string,
): Promise<{ html: string; host: string; cookieHeader: string } | null> {
  const hosts = [...new Set(aaMirrors.map((h) => h.replace(/^https?:\/\//, "")))];
  const detailHost = detailUrl?.match(/^https?:\/\/([^/]+)/)?.[1]?.replace(/^https?:\/\//, "");
  if (detailHost?.includes("annas-archive")) hosts.unshift(detailHost);

  for (const host of hosts) {
    try {
      const url = `https://${host}/md5/${md5}`;
      const res = await fetch(url, {
        signal: AbortSignal.timeout(PAGE_TIMEOUT_MS),
        headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml" },
        redirect: "follow",
      });
      if (!res.ok) continue;
      const html = await res.text();
      if (html.length > 1000) {
        return { html, host, cookieHeader: cookieHeaderFromResponse(res) };
      }
    } catch {
      // try next mirror
    }
  }
  return null;
}

async function probeLibgenAdsUrl(
  adsUrl: string,
  md5: string,
): Promise<{ url: string; referer: string } | null> {
  try {
    const host = new URL(adsUrl).host;
    const html = await fetchText(adsUrl, {
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
      headers: { "User-Agent": UA },
    });
    const getUrl = parseLibgenGetUrl(html, host, md5);
    const verified = getUrl
      ? await verifyDownloadUrl(getUrl, adsUrl, PROBE_TIMEOUT_MS)
      : null;
    return verified ? { url: verified, referer: adsUrl } : null;
  } catch {
    return null;
  }
}

async function probeDirectHttpUrl(
  url: string,
  referer: string,
  cookieHeader?: string,
): Promise<{ url: string; referer: string } | null> {
  const headers = probeHeaders(referer, cookieHeader);
  // Single verify round-trip (HEAD + ranged GET); it already follows redirects
  // and rejects HTML/challenge stubs, so a second fetch only adds latency.
  const verified = await verifyDownloadUrl(url, referer, PROBE_TIMEOUT_MS, headers);
  return verified ? { url: verified, referer } : null;
}

/** Extract the actual file link from an Anna's Archive slow-download waiting page. */
export function parseSlowDownloadLink(html: string, base: string): string | null {
  const $ = cheerio.load(html);
  let found: string | null = null;

  $("a").each((_, el) => {
    if (found) return;
    const href = ($(el).attr("href") ?? "").trim();
    const text = $(el).text().toLowerCase();
    if (!href) return;
    if (/slow_download|fast_download|\/md5\/|\.onion|z-lib|zlibrary/i.test(href)) return;
    if (/download now|download 📚|📚|click here to download|now\b/i.test(text)) {
      found = href;
    }
  });

  if (!found) {
    const m =
      html.match(/href="([^"]*(?:get\.php\?[^"]*|\/d\/[^"]*|\/dl\/[^"]*))"/i) ??
      html.match(/(https?:\/\/[^\s"'<>]+\/(?:get\.php\?[^\s"'<>]+|d\/[^\s"'<>]+))/i);
    found = m?.[1] ?? null;
  }

  if (!found) return null;
  try {
    return found.startsWith("http") ? found : new URL(found, base).href;
  } catch {
    return null;
  }
}

async function probeAaSlowDownload(
  url: string,
  referer: string,
  cookieHeader?: string,
): Promise<{ url: string; referer: string } | null> {
  const headers = probeHeaders(referer, cookieHeader);
  try {
    const res = await fetch(url, {
      redirect: "follow",
      headers,
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    });
    const finalUrl = res.url || url;
    const ct = (res.headers.get("content-type") ?? "").toLowerCase();
    const html = ct.includes("text/html") || ct === "" ? await res.text() : "";
    const dl = html ? parseSlowDownloadLink(html, finalUrl) : null;

    if (!dl) return null;
    const verified = await verifyDownloadUrl(dl, finalUrl, PROBE_TIMEOUT_MS, headers);
    return { url: verified ?? dl, referer: finalUrl };
  } catch {
    return null;
  }
}

interface LibgenPwLinksResponse {
  isError?: boolean;
  result?: { list?: unknown[] };
}

function libgenPwDownloadUrl(entry: unknown): string | null {
  if (typeof entry === "string") return entry.startsWith("http") ? entry : null;
  if (entry && typeof entry === "object") {
    const row = entry as Record<string, unknown>;
    for (const key of ["url", "href", "link", "downloadUrl"]) {
      const v = row[key];
      if (typeof v === "string" && v.startsWith("http")) return v;
    }
    const host = row.host ?? row.domain;
    const path = row.path ?? row.uri ?? row.url;
    if (typeof host === "string" && typeof path === "string") {
      const base = host.startsWith("http") ? host : `https://${host}`;
      return `${base}${path.startsWith("/") ? path : `/${path}`}`;
    }
  }
  return null;
}

async function probeLibgenPwApi(
  md5: string,
): Promise<{ url: string; referer: string } | null> {
  const referer = `https://libgen.pw/book/${md5}`;
  try {
    const res = await fetch(`https://libgen.pw/api/download/links-by-id?id=${md5}`, {
      headers: { "User-Agent": UA, Accept: "application/json" },
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as LibgenPwLinksResponse;
    if (data.isError) return null;
    const list = data.result?.list ?? [];
    const probes = list
      .map((entry) => libgenPwDownloadUrl(entry))
      .filter((u): u is string => Boolean(u))
      .slice(0, 6)
      .map((url) => probeDirectHttpUrl(url, referer));
    const results = await Promise.all(probes);
    return results.find((r) => r) ?? null;
  } catch {
    return null;
  }
}

async function probeLink(
  link: ClassifiedLink,
  md5: string,
  referer: string,
  cookieHeader?: string,
): Promise<{ url: string; referer: string } | null> {
  switch (link.kind) {
    case "libgen_pw":
      return probeLibgenPwApi(md5);
    case "libgen_ads":
      return probeLibgenAdsUrl(link.url, md5);
    case "libgen_file": {
      try {
        const host = new URL(link.url).host;
        return probeLibgenAdsUrl(libgenDownloadUrl(md5, host), md5);
      } catch {
        return probeDirectHttpUrl(link.url, referer, cookieHeader);
      }
    }
    case "aa_slow_partner":
      return probeAaSlowDownload(link.url, referer, cookieHeader);
    case "aa_ipfs":
    case "aa_fast_partner":
    case "ipfs_gateway":
    case "partner":
      return probeDirectHttpUrl(link.url, referer, cookieHeader);
    case "magnet":
      return null;
    default:
      return null;
  }
}

export async function resolveAnnaFallbackLinks(
  md5: string,
  links: ClassifiedLink[],
  aaHost: string,
  opts: { skipKinds?: DownloadLinkKind[]; cookieHeader?: string } = {},
): Promise<{ url: string; referer: string } | null> {
  const skip = new Set(opts.skipKinds ?? []);
  const referer = `https://${aaHost.replace(/^https?:\/\//, "")}/md5/${md5}`;
  const cookieHeader = opts.cookieHeader;

  const buckets = new Map<DownloadLinkKind, ClassifiedLink[]>();
  for (const link of links) {
    if (skip.has(link.kind)) continue;
    const list = buckets.get(link.kind) ?? [];
    list.push(link);
    buckets.set(link.kind, list);
  }

  // Per-kind caps. aa_fast_partner is intentionally excluded: it always needs a
  // paid membership (redirects to /fast_download_not_member) so it never resolves
  // headless and only wastes a probe slot.
  const caps: Partial<Record<DownloadLinkKind, number>> = {
    libgen_file: 3,
    libgen_ads: 3,
    aa_ipfs: 2,
    ipfs_gateway: 4,
    partner: 4,
    aa_slow_partner: 3,
  };

  const tasks: Array<Promise<{ url: string; referer: string } | null>> = [];
  for (const [kind, cap] of Object.entries(caps) as [DownloadLinkKind, number][]) {
    let batch = buckets.get(kind);
    if (!batch?.length) continue;
    if (kind === "aa_slow_partner") {
      batch = [...batch].sort((a, b) => slowPartnerServer(b.url) - slowPartnerServer(a.url));
    }
    for (const link of batch.slice(0, cap)) {
      tasks.push(probeLink(link, md5, referer, cookieHeader));
    }
  }
  // libgen.pw is an md5-keyed API, so probe it once (only if the page linked it).
  if (!skip.has("libgen_pw") && buckets.get("libgen_pw")?.length) {
    tasks.push(probeLibgenPwApi(md5));
  }

  // Probe every candidate concurrently and take the first VERIFIED link. A
  // sequential per-kind scan took 30-40s (each libgen probe ~8s) and got cut off
  // by the phase deadline even when a working partner/ipfs link existed.
  const result = await firstResolved(tasks);
  return result;
}

/** Resolve to the first task that yields a truthy value; null if all fail. */
function firstResolved<T>(tasks: Array<Promise<T | null>>): Promise<T | null> {
  if (!tasks.length) return Promise.resolve(null);
  return new Promise((resolve) => {
    let pending = tasks.length;
    let settled = false;
    const done = (value: T | null) => {
      if (settled) return;
      if (value) {
        settled = true;
        resolve(value);
      } else if (--pending === 0) {
        resolve(null);
      }
    };
    for (const task of tasks) task.then(done, () => done(null));
  });
}

/** Legacy entry — libgen links on AA page only. Prefer chain.ts phased resolve. */
export async function resolveAnnaMd5Links(
  md5: string,
  aaMirrors: string[],
  detailUrl?: string,
): Promise<{ url: string; referer: string } | null> {
  const page = await fetchAaMd5Page(md5, aaMirrors, detailUrl);
  if (!page) return null;
  const links = extractClassifiedLinks(page.html, page.host);
  const libgenOnly = links.filter((l) => l.kind === "libgen_ads" || l.kind === "libgen_file");
  for (const link of libgenOnly) {
    const referer = `https://${page.host}/md5/${md5}`;
    const resolved = await probeLink(link, md5, referer, page.cookieHeader);
    if (resolved) return resolved;
  }
  return resolveAnnaFallbackLinks(md5, links, page.host, {
    cookieHeader: page.cookieHeader,
  });
}
