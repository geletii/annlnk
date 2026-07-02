import { readFile, writeFile, mkdir } from "node:fs/promises";
import { annaMirrorsCachePath } from "../config/paths.js";
import { fetchJson } from "../util/format.js";

export const DEFAULT_ANNA_MIRRORS = [
  "annas-archive.pk",
  "annas-archive.gd",
  "annas-archive.gl",
  "annas-archive.li",
];

const MIRROR_HOST_RE = /annas-archive\.[a-z0-9.-]+/gi;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const PROBE_TIMEOUT_MS = 5_000;
const MAX_PROBE_HOSTS = 6;

export interface SlumMirror {
  host: string;
  healthy: boolean;
  latencyMs?: number;
}

interface MirrorCache {
  ts: number;
  mirrors: string[];
}

function dedupeHosts(hosts: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const host of hosts) {
    const h = host.replace(/^https?:\/\//, "").toLowerCase();
    if (!h || seen.has(h)) continue;
    seen.add(h);
    out.push(h);
  }
  return out;
}

export function parseAnnaMirrorsFromHtml(html: string): string[] {
  const hosts: string[] = [];
  let m: RegExpExecArray | null;
  MIRROR_HOST_RE.lastIndex = 0;
  while ((m = MIRROR_HOST_RE.exec(html))) {
    const h = m[0].toLowerCase();
    if (!hosts.includes(h)) hosts.push(h);
  }
  return hosts;
}

async function fetchMirrorsFromFaq(seed: string): Promise<string[]> {
  const res = await fetch(`https://${seed}/faq`, {
    signal: AbortSignal.timeout(10_000),
    headers: { "User-Agent": "annlnk/1.0" },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();
  return parseAnnaMirrorsFromHtml(html);
}

export async function discoverAnnaMirrors(seed?: string): Promise<string[]> {
  const seeds = dedupeHosts([
    seed ?? "",
    ...DEFAULT_ANNA_MIRRORS,
  ]);

  for (const host of seeds) {
    try {
      const found = await fetchMirrorsFromFaq(host);
      if (found.length) return found;
    } catch {
      // try next seed
    }
  }

  return [...DEFAULT_ANNA_MIRRORS];
}

export async function rankAnnaMirrors(candidates: string[]): Promise<string[]> {
  const unique = dedupeHosts(candidates);
  if (!unique.length) return [...DEFAULT_ANNA_MIRRORS];

  const toProbe = unique.slice(0, MAX_PROBE_HOSTS);
  const tail = unique.slice(MAX_PROBE_HOSTS);

  const probes = await Promise.allSettled(
    toProbe.map(async (host) => {
      const start = Date.now();
      const res = await fetch(`https://${host}/`, {
        method: "HEAD",
        signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
        headers: { "User-Agent": "annlnk/1.0" },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return { host, latencyMs: Date.now() - start };
    }),
  );

  const ok = probes
    .filter(
      (p): p is PromiseFulfilledResult<{ host: string; latencyMs: number }> =>
        p.status === "fulfilled",
    )
    .map((p) => p.value)
    .sort((a, b) => a.latencyMs - b.latencyMs)
    .map((x) => x.host);

  const failed = toProbe.filter((h) => !ok.includes(h));
  return ok.length ? [...ok, ...failed, ...tail] : [...unique];
}

export async function pickBestMirror(candidates: string[]): Promise<string> {
  const ranked = await rankAnnaMirrors(candidates);
  return ranked[0] ?? DEFAULT_ANNA_MIRRORS[0];
}

async function loadMirrorCache(): Promise<MirrorCache | null> {
  try {
    const raw = await readFile(annaMirrorsCachePath(), "utf8");
    return JSON.parse(raw) as MirrorCache;
  } catch {
    return null;
  }
}

async function saveMirrorCache(cache: MirrorCache): Promise<void> {
  const dir = annaMirrorsCachePath().replace(/\/[^/]+$/, "");
  await mkdir(dir, { recursive: true });
  await writeFile(annaMirrorsCachePath(), JSON.stringify(cache, null, 2), "utf8");
}

export interface AnnaMirrorBootstrap {
  mirrors: string[];
  primary: string;
  fromCache: boolean;
}

export async function bootstrapAnnaMirrors(
  seed?: string,
  opts?: { skipCache?: boolean },
): Promise<AnnaMirrorBootstrap> {
  if (!opts?.skipCache) {
    const cached = await loadMirrorCache();
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS && cached.mirrors.length) {
      return {
        mirrors: cached.mirrors,
        primary: cached.mirrors[0],
        fromCache: true,
      };
    }
  }

  const discovered = await discoverAnnaMirrors(seed);
  const candidates = dedupeHosts([
    seed ?? "",
    ...discovered,
    ...DEFAULT_ANNA_MIRRORS,
  ]);
  const mirrors = await rankAnnaMirrors(candidates);

  await saveMirrorCache({ ts: Date.now(), mirrors });

  return {
    mirrors,
    primary: mirrors[0] ?? DEFAULT_ANNA_MIRRORS[0],
    fromCache: false,
  };
}

interface FastDownloadResponse {
  download_url?: string;
  error?: string;
}

export async function resolveAnnaFast(
  md5: string,
  secretKey: string,
  host: string,
): Promise<string | null> {
  const base = host.replace(/^https?:\/\//, "");
  const url = `https://${base}/dyn/api/fast_download.json?md5=${md5}&key=${encodeURIComponent(secretKey)}`;
  try {
    const data = await fetchJson<FastDownloadResponse>(url);
    return data.download_url ?? null;
  } catch {
    return null;
  }
}
