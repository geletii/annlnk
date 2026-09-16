import envPaths from "env-paths";
import { homedir } from "node:os";
import { join } from "node:path";

const paths = envPaths("annlnk", { suffix: "" });

export function stateDir(): string {
  return paths.data;
}

export function defaultDownloadDir(): string {
  const fromEnv = process.env.ANNLNK_DOWNLOAD_DIR?.trim();
  if (fromEnv) return fromEnv;
  return join(homedir(), "Downloads", "books");
}

export function queuePath(): string {
  return join(stateDir(), "queue.json");
}

export function historyPath(): string {
  return join(stateDir(), "history.json");
}

export function configPath(): string {
  return join(stateDir(), "config.json");
}

export function mirrorsCachePath(): string {
  return join(stateDir(), "mirrors.json");
}

export function resolveCachePath(): string {
  return join(stateDir(), "resolve-cache.json");
}

export function sourceCookiesPath(): string {
  return join(stateDir(), "source-cookies.json");
}
