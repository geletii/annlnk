import { readFile, writeFile, mkdir } from "node:fs/promises";
import { mirrorsCachePath } from "../config/paths.js";
import { fetchJson } from "../util/format.js";

export const DEFAULT_ANNA_MIRRORS = [
  "annas-archive.pk",
  "annas-archive.gd",
  "annas-archive.gl",
];

export const DEFAULT_LIBGEN_MIRRORS = [
  "libgen.li",
  "libgen.bz",
  "libgen.vg",
  "libgen.gl",
  "libgen.la",
];

const DEFAULT_REGISTRY_URL =
  "https://raw.githubusercontent.com/geletii/annlnk/main/mirrors.json";
const ANNA_HOST_RE = /\bannas-archive\.[a-z]{2,24}\b/gi;
const LIBGEN_HOST_RE = /\blibgen\.[a-z]{2,24}\b/gi;
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const PROBE_TIMEOUT_MS = 5_000;
const MAX_PROBE_HOSTS = 6;

export interface SlumMirror {
  host: string;
  healthy: boolean;
  latencyMs?: number;
}

interface MirrorCache {
  ts: number;
  anna: string[];
  libgen: string[];
}

export interface MirrorRegistry {
  anna: string[];
  libgen: string[];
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
  return parseHosts(html, ANNA_HOST_RE);
}

export function parseLibgenMirrorsFromHtml(html: string): string[] {
  return parseHosts(html, LIBGEN_HOST_RE);
}

function parseHosts(text: string, pattern: RegExp): string[] {
  const hosts: string[] = [];
  let m: RegExpExecArray | null;
  pattern.lastIndex = 0;
  while ((m = pattern.exec(text))) {
    const h = m[0].toLowerCase();
    if (!hosts.includes(h)) hosts.push(h);
  }
  return hosts;
}

export function parseMirrorRegistry(raw: string): MirrorRegistry {
  const value = JSON.parse(raw) as { anna?: unknown; libgen?: unknown };
  const exactHosts = (items: unknown, pattern: RegExp): string[] => {
    if (!Array.isArray(items)) return [];
    return dedupeHosts(
      items
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.replace(/^https?:\/\//, "").replace(/\/$/, ""))
        .filter((item) => {
          pattern.lastIndex = 0;
          return pattern.test(item) && pattern.lastIndex === item.length;
        }),
    );
  };
  const anna = exactHosts(value.anna, ANNA_HOST_RE);
  const libgen = exactHosts(value.libgen, LIBGEN_HOST_RE);
  if (!anna.length && !libgen.length) throw new Error("Empty mirror registry");
  return { anna, libgen };
}

async function fetchText(url: string): Promise<string> {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(8_000),
    headers: { "User-Agent": "annlnk/1.0" },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

async function fetchRegistry(): Promise<MirrorRegistry> {
  const url =
    process.env.ANNLNK_MIRROR_REGISTRY_URL?.trim() || DEFAULT_REGISTRY_URL;
  return parseMirrorRegistry(await fetchText(url));
}

async function discoverRemoteMirrors(): Promise<MirrorRegistry> {
  const [registry, annaSlum, libgenSlum] = await Promise.allSettled([
    fetchRegistry(),
    fetchText("https://open-slum.org/annas.html"),
    fetchText("https://open-slum.org/libgen.html"),
  ]);

  const configured =
    registry.status === "fulfilled"
      ? registry.value
      : { anna: [] as string[], libgen: [] as string[] };
  return {
    anna: dedupeHosts([
      ...configured.anna,
      ...(annaSlum.status === "fulfilled"
        ? parseAnnaMirrorsFromHtml(annaSlum.value)
        : []),
    ]),
    libgen: dedupeHosts([
      ...configured.libgen,
      ...(libgenSlum.status === "fulfilled"
        ? parseLibgenMirrorsFromHtml(libgenSlum.value)
        : []),
    ]),
  };
}

export async function discoverAnnaMirrors(seed?: string): Promise<string[]> {
  const remote = await discoverRemoteMirrors();
  return dedupeHosts([seed ?? "", ...remote.anna, ...DEFAULT_ANNA_MIRRORS]);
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
    const raw = await readFile(mirrorsCachePath(), "utf8");
    const cache = JSON.parse(raw) as MirrorCache;
    return Array.isArray(cache.anna) && Array.isArray(cache.libgen) ? cache : null;
  } catch {
    return null;
  }
}

async function saveMirrorCache(cache: MirrorCache): Promise<void> {
  const dir = mirrorsCachePath().replace(/\/[^/]+$/, "");
  await mkdir(dir, { recursive: true });
  await writeFile(mirrorsCachePath(), JSON.stringify(cache, null, 2), "utf8");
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
  const registry = await bootstrapMirrorRegistry(seed, undefined, opts);
  return {
    mirrors: registry.anna,
    primary: registry.anna[0] ?? DEFAULT_ANNA_MIRRORS[0],
    fromCache: registry.fromCache,
  };
}

export interface MirrorRegistryBootstrap extends MirrorRegistry {
  fromCache: boolean;
}

export async function bootstrapMirrorRegistry(
  annaSeed?: string,
  libgenSeed?: string,
  opts?: { skipCache?: boolean },
): Promise<MirrorRegistryBootstrap> {
  if (!opts?.skipCache) {
    const cached = await loadMirrorCache();
    if (
      cached &&
      Date.now() - cached.ts < CACHE_TTL_MS &&
      cached.anna.length &&
      cached.libgen.length
    ) {
      return {
        anna: cached.anna,
        libgen: cached.libgen,
        fromCache: true,
      };
    }
  }

  const stale = await loadMirrorCache();
  let remote: MirrorRegistry;
  try {
    remote = await discoverRemoteMirrors();
  } catch {
    remote = { anna: [], libgen: [] };
  }
  const annaCandidates = dedupeHosts([
    annaSeed ?? "",
    ...remote.anna,
    ...(stale?.anna ?? []),
    ...DEFAULT_ANNA_MIRRORS,
  ]);
  const libgenCandidates = dedupeHosts([
    libgenSeed ?? "",
    ...remote.libgen,
    ...(stale?.libgen ?? []),
    ...DEFAULT_LIBGEN_MIRRORS,
  ]);
  const [anna, libgen] = await Promise.all([
    rankAnnaMirrors(annaCandidates),
    rankAnnaMirrors(libgenCandidates),
  ]);

  await saveMirrorCache({ ts: Date.now(), anna, libgen });

  return {
    anna,
    libgen,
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
