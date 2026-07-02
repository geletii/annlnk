import { readJsonFile, writeFileAtomic } from "../util/atomic.js";
import { resolveCachePath, stateDir } from "../config/paths.js";
import { mkdir } from "node:fs/promises";

export interface CachedResolve {
  url: string;
  referer: string;
  ts: number;
}

type ResolveCacheFile = Record<string, CachedResolve>;

async function loadAll(): Promise<ResolveCacheFile> {
  return readJsonFile<ResolveCacheFile>(resolveCachePath(), {});
}

export async function getCachedResolve(md5: string): Promise<CachedResolve | null> {
  const all = await loadAll();
  return all[md5.toLowerCase()] ?? null;
}

export async function setCachedResolve(
  md5: string,
  url: string,
  referer: string,
): Promise<void> {
  await mkdir(stateDir(), { recursive: true });
  const all = await loadAll();
  all[md5.toLowerCase()] = { url, referer, ts: Date.now() };
  writeFileAtomic(resolveCachePath(), JSON.stringify(all, null, 2));
}
