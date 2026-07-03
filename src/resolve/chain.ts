import type { BookResult } from "../sources/types.js";
import type { Config } from "../config/config.js";
import { annaDetailUrl, getAnnaMirrors, getResolveAnnaMirrors } from "../config/config.js";
import { LIBGEN_MIRRORS, tryLibgenMirrorsParallel } from "../sources/libgen.js";
import {
  extractClassifiedLinks,
  fetchAaMd5Page,
  resolveAnnaFallbackLinks,
} from "./anna-md5.js";
import { resolveAnnaFast } from "./anna-fast.js";
import { getCachedResolve, setCachedResolve } from "./cache.js";
import { verifyDownloadUrl } from "../sources/libgen.js";
import { withDeadline } from "../util/deadline.js";

export interface ResolveContext {
  config: Config;
  book: BookResult;
}

export interface ResolveResult {
  url: string;
  method: "libgen" | "anna_fast" | "aa_partner";
  referer?: string;
  expectedBytes?: number;
}

const LIBGEN_PHASE_MS = 5_000;
const LIBGEN_OPTS = { fetchTimeoutMs: 3_000, verifyTimeoutMs: 4_000 };
const VERIFY_TIMEOUT_MS = 12_000;
const AA_FALLBACK_MS = 14_000;

/** Link kinds that can realistically yield a direct file without a key/browser. */
const HEADLESS_RESOLVABLE_KINDS = new Set([
  "libgen_pw",
  "libgen_ads",
  "libgen_file",
  "aa_ipfs",
  "ipfs_gateway",
]);

function libgenHostsForBook(config: Config, detailUrl?: string): string[] {
  const hosts = [config.libgenBaseUrl ?? "libgen.li", ...LIBGEN_MIRRORS];
  const detailHost = detailUrl?.match(/^https?:\/\/([^/]+)/)?.[1];
  if (detailHost?.includes("libgen")) hosts.unshift(detailHost);

  const seen = new Set<string>();
  const out: string[] = [];
  for (const h of hosts) {
    const host = h.replace(/^https?:\/\//, "");
    if (!host || seen.has(host)) continue;
    seen.add(host);
    out.push(host);
  }
  return out;
}

export async function resolveDownloadUrl(ctx: ResolveContext): Promise<ResolveResult> {
  const { config, book } = ctx;
  const errors: string[] = [];

  const cached = await getCachedResolve(book.md5);
  if (cached) {
    const ok = await verifyDownloadUrl(cached.url, cached.referer, VERIFY_TIMEOUT_MS);
    if (ok) {
      return {
        url: ok,
        method: cached.url.includes("annas-archive") ? "aa_partner" : "libgen",
        referer: cached.referer,
        expectedBytes: book.sizeBytes > 0 ? book.sizeBytes : undefined,
      };
    }
  }

  const libgenHosts = libgenHostsForBook(config, book.detailUrl);
  const aaDetail = annaDetailUrl(config, book.md5, book.detailUrl);
  const aaMirrors = getResolveAnnaMirrors(config);

  const libgen = await withDeadline(LIBGEN_PHASE_MS, () =>
    tryLibgenMirrorsParallel(book.md5, libgenHosts, LIBGEN_OPTS),
  );
  if (libgen) {
    void setCachedResolve(book.md5, libgen.url, libgen.referer);
    return {
      url: libgen.url,
      method: "libgen",
      referer: libgen.referer,
      expectedBytes: book.sizeBytes > 0 ? book.sizeBytes : undefined,
    };
  }
  errors.push(`LibGen phase: no mirror responded (${libgenHosts.length} hosts, ${LIBGEN_PHASE_MS}ms)`);

  const page = await fetchAaMd5Page(book.md5, aaMirrors, aaDetail);
  if (page) {
    const links = extractClassifiedLinks(page.html, page.host);
    const aa = await withDeadline(AA_FALLBACK_MS, () =>
      resolveAnnaFallbackLinks(book.md5, links, page.host, {
        skipKinds: ["magnet"],
        cookieHeader: page.cookieHeader,
      }),
    );
    if (aa) {
      void setCachedResolve(book.md5, aa.url, aa.referer);
      return {
        url: aa.url,
        method: "aa_partner",
        referer: aa.referer,
        expectedBytes: book.sizeBytes > 0 ? book.sizeBytes : undefined,
      };
    }
    const kinds = new Set(links.map((l) => l.kind));
    const hasHeadlessOption = [...kinds].some((k) => HEADLESS_RESOLVABLE_KINDS.has(k));
    if (kinds.size > 0 && !hasHeadlessOption && !config.annasSecretKey) {
      errors.push(
        "This title isn't on LibGen and Anna's Archive offers it only via " +
          "membership (fast) or DDoS-Guarded slow servers. Set ANNAS_SECRET_KEY " +
          "or use a VPN to download it.",
      );
    } else {
      errors.push(
        `AA fallback: no working link among ${links.length} candidates (${[...kinds].join(", ") || "none"}) on ${page.host}`,
      );
    }
  } else {
    errors.push(`AA md5 page phase: unreachable (${aaMirrors.join(", ")})`);
  }

  if (config.annasSecretKey) {
    const mirrors = getAnnaMirrors(config);
    for (const host of mirrors) {
      const url = await resolveAnnaFast(book.md5, config.annasSecretKey, host);
      if (url) return { url, method: "anna_fast" };
    }
    errors.push("Anna fast API failed");
  } else {
    errors.push("Set ANNAS_SECRET_KEY for fast Anna's Archive downloads");
  }

  throw new Error(`Could not resolve download URL: ${errors.join("; ")}`);
}
