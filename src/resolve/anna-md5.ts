import * as cheerio from "cheerio";
import { fetchText } from "../util/format.js";
import {
  parseLibgenGetUrl,
  verifyDownloadUrl,
} from "../sources/libgen.js";

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const PROBE_TIMEOUT_MS = 15_000;
const PAGE_TIMEOUT_MS = 15_000;

export function extractAnnaDownloadLinks(html: string, aaHost: string): string[] {
  const $ = cheerio.load(html);
  const links = new Set<string>();
  const host = aaHost.replace(/^https?:\/\//, "");

  $('a[href*="file.php"], a[href*="ads.php"]').each((_, el) => {
    const href = ($(el).attr("href") ?? "").split('"')[0].split("<")[0];
    if (!href || /\.onion/i.test(href)) return;
    if (/file\.php|ads\.php\?md5=/i.test(href)) {
      links.add(href.startsWith("http") ? href : `https://${host}${href}`);
    }
  });

  const re = /https?:\/\/[^\s"'<>]+(?:file\.php\?id=\d+|ads\.php\?md5=[a-f0-9]{32})/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    if (!/\.onion/i.test(m[0])) links.add(m[0]);
  }

  return [...links];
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
    if (!getUrl) return null;
    const verified = await verifyDownloadUrl(getUrl, adsUrl, PROBE_TIMEOUT_MS);
    return verified ? { url: verified, referer: adsUrl } : { url: getUrl, referer: adsUrl };
  } catch {
    return null;
  }
}

async function probeDirectLink(url: string): Promise<{ url: string; referer: string } | null> {
  const referer = new URL(url).origin + "/";
  const verified = await verifyDownloadUrl(url, referer, PROBE_TIMEOUT_MS);
  if (!verified) return null;
  return { url: verified, referer };
}

async function fetchLinksFromHost(host: string, md5: string): Promise<string[]> {
  try {
    const html = await fetchText(`https://${host}/md5/${md5}`, {
      signal: AbortSignal.timeout(PAGE_TIMEOUT_MS),
      headers: { "User-Agent": UA },
    });
    return extractAnnaDownloadLinks(html, host);
  } catch {
    return [];
  }
}

export async function resolveAnnaMd5Links(
  md5: string,
  aaMirrors: string[],
  detailUrl?: string,
): Promise<{ url: string; referer: string } | null> {
  const hosts = [...new Set(aaMirrors.map((h) => h.replace(/^https?:\/\//, "")))];
  const detailHost = detailUrl?.match(/^https?:\/\/([^/]+)/)?.[1]?.replace(/^https?:\/\//, "");
  if (detailHost?.includes("annas-archive")) {
    hosts.unshift(detailHost);
  }

  const pageSets = await Promise.all(hosts.map((host) => fetchLinksFromHost(host, md5)));
  const links = new Set<string>();
  for (const set of pageSets) {
    for (const link of set) links.add(link);
  }

  const adsLinks = [...links].filter((l) => /ads\.php/i.test(l));
  const fileLinks = [...links].filter((l) => /file\.php/i.test(l));

  for (const link of adsLinks) {
    const resolved = await probeLibgenAdsUrl(link, md5);
    if (resolved) return resolved;
  }

  for (const link of fileLinks) {
    const resolved = await probeDirectLink(link);
    if (resolved) return resolved;
  }

  return null;
}
