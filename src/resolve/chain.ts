import type { BookResult } from "../sources/types.js";
import type { Config } from "../config/config.js";
import { annaDetailUrl, getAnnaMirrors, getResolveAnnaMirrors } from "../config/config.js";
import { LIBGEN_MIRRORS, tryLibgenMirrorsParallel } from "../sources/libgen.js";
import { resolveAnnaMd5Links } from "./anna-md5.js";
import { resolveAnnaFast } from "./anna-fast.js";
import { getCachedResolve, setCachedResolve } from "./cache.js";
import { verifyDownloadUrl } from "../sources/libgen.js";

export interface ResolveContext {
  config: Config;
  book: BookResult;
}

export interface ResolveResult {
  url: string;
  method: "libgen" | "anna_fast";
  referer?: string;
  expectedBytes?: number;
}

const RESOLVE_TIMEOUT = { fetchTimeoutMs: 12_000, verifyTimeoutMs: 15_000 };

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

function firstResolved(
  tasks: Array<Promise<{ url: string; referer: string } | null>>,
): Promise<{ url: string; referer: string } | null> {
  return new Promise((resolve) => {
    let pending = tasks.length;
    let settled = false;

    for (const task of tasks) {
      void task.then((result) => {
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

export async function resolveDownloadUrl(ctx: ResolveContext): Promise<ResolveResult> {
  const { config, book } = ctx;
  const errors: string[] = [];

  const cached = await getCachedResolve(book.md5);
  if (cached) {
    const ok = await verifyDownloadUrl(cached.url, cached.referer, RESOLVE_TIMEOUT.verifyTimeoutMs);
    if (ok) {
      return {
        url: ok,
        method: "libgen",
        referer: cached.referer,
        expectedBytes: book.sizeBytes > 0 ? book.sizeBytes : undefined,
      };
    }
  }

  const libgenHosts = libgenHostsForBook(config, book.detailUrl);
  const aaDetail = annaDetailUrl(config, book.md5, book.detailUrl);
  const aaMirrors = getResolveAnnaMirrors(config);

  const libgenTask = tryLibgenMirrorsParallel(book.md5, libgenHosts, RESOLVE_TIMEOUT);
  const aaTask = resolveAnnaMd5Links(book.md5, aaMirrors, aaDetail);

  const resolved = await firstResolved([libgenTask, aaTask]);

  if (resolved) {
    void setCachedResolve(book.md5, resolved.url, resolved.referer);
    return {
      url: resolved.url,
      method: "libgen",
      referer: resolved.referer,
      expectedBytes: book.sizeBytes > 0 ? book.sizeBytes : undefined,
    };
  }
  errors.push("LibGen mirrors unavailable (try VPN or retry later)");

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
