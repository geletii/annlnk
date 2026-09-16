import { readFile, writeFile, mkdir } from "node:fs/promises";
import {
  DEFAULT_ANNA_MIRRORS,
  DEFAULT_LIBGEN_MIRRORS,
} from "../mirrors/slum.js";
import { configPath, defaultDownloadDir, stateDir } from "./paths.js";

export interface Config {
  downloadDir: string;
  annaBaseUrl: string;
  libgenBaseUrl: string;
  /** Discovered and latency-ranked AA mirrors (set at boot). */
  annaMirrors?: string[];
  /** Remotely discovered and latency-ranked LibGen mirrors (set at boot). */
  libgenMirrors?: string[];
  preferredFormat?: string;
  preferredLang?: string;
  annasSecretKey?: string;
}

const DEFAULTS: Config = {
  downloadDir: defaultDownloadDir(),
  annaBaseUrl: process.env.ANNAS_BASE_URL?.trim() || "annas-archive.pk",
  libgenBaseUrl: "libgen.li",
  preferredFormat: undefined,
  preferredLang: undefined,
  annasSecretKey: process.env.ANNAS_SECRET_KEY?.trim() || undefined,
};

export async function loadConfig(): Promise<Config> {
  try {
    const raw = await readFile(configPath(), "utf8");
    const parsed = JSON.parse(raw) as Partial<Config>;
    return {
      ...DEFAULTS,
      ...parsed,
      annasSecretKey:
        parsed.annasSecretKey || process.env.ANNAS_SECRET_KEY?.trim() || undefined,
      annaBaseUrl:
        parsed.annaBaseUrl || process.env.ANNAS_BASE_URL?.trim() || DEFAULTS.annaBaseUrl,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export async function saveConfig(config: Config): Promise<void> {
  await mkdir(stateDir(), { recursive: true });
  await writeFile(configPath(), JSON.stringify(config, null, 2), "utf8");
}

export function getAnnaMirrors(config: Config): string[] {
  const primary = config.annaBaseUrl.replace(/^https?:\/\//, "");
  const pool = config.annaMirrors?.length ? config.annaMirrors : DEFAULT_ANNA_MIRRORS;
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

export function getResolveAnnaMirrors(config: Config): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const host of [
    config.annaBaseUrl,
    ...(config.annaMirrors ?? []),
    ...DEFAULT_ANNA_MIRRORS,
  ]) {
    const h = host.replace(/^https?:\/\//, "").toLowerCase();
    if (!h || seen.has(h)) continue;
    seen.add(h);
    out.push(h);
  }
  return out;
}

export function getLibgenMirrors(config: Config): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const host of [
    config.libgenBaseUrl,
    ...(config.libgenMirrors ?? []),
    ...DEFAULT_LIBGEN_MIRRORS,
  ]) {
    const h = host.replace(/^https?:\/\//, "").toLowerCase();
    if (!h || seen.has(h)) continue;
    seen.add(h);
    out.push(h);
  }
  return out;
}

export function annaDetailUrl(config: Config, md5: string, detailUrl?: string): string {
  if (detailUrl?.includes("annas-archive")) {
    const host = detailUrl.match(/^https?:\/\/([^/]+)/)?.[1] ?? "annas-archive.pk";
    return `https://${host.replace(/^https?:\/\//, "")}/md5/${md5}`;
  }
  const reliable = getResolveAnnaMirrors(config)[0] ?? "annas-archive.pk";
  return `https://${reliable}/md5/${md5}`;
}
