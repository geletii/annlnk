import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { sourceCookiesPath } from "../config/paths.js";
import {
  isBotChallenge,
  mergeCookies,
  parseCookieHeader,
  parseSetCookie,
  serializeCookies,
} from "../util/cookies.js";

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

type HostCookies = Record<string, string>;
interface HostSession {
  cookies: HostCookies;
  userAgent?: string;
}
type CookieJar = Record<string, HostSession>;

let memJar: CookieJar | null = null;
let saveQueue: Promise<void> = Promise.resolve();

function envCookies(name?: string): HostCookies {
  const raw = name ? process.env[name]?.trim() : undefined;
  return raw ? parseCookieHeader(raw) : {};
}

function flareUrl(): string | undefined {
  const raw = process.env.FLARESOLVERR_URL?.trim();
  if (!raw) return undefined;
  return raw.replace(/\/$/, "") + (raw.includes("/v1") ? "" : "/v1");
}

async function loadJar(): Promise<CookieJar> {
  if (memJar) return memJar;
  try {
    const raw = await readFile(sourceCookiesPath(), "utf8");
    const parsed = JSON.parse(raw) as Record<string, HostSession | HostCookies>;
    memJar = {};
    for (const [host, value] of Object.entries(parsed)) {
      memJar[host] =
        "cookies" in value
          ? (value as HostSession)
          : { cookies: value as HostCookies };
    }
  } catch {
    memJar = {};
  }
  return memJar;
}

async function saveJar(jar: CookieJar): Promise<void> {
  memJar = jar;
  const path = sourceCookiesPath();
  const body = JSON.stringify(jar, null, 2);
  saveQueue = saveQueue.catch(() => {}).then(async () => {
    await mkdir(path.replace(/\/[^/]+$/, ""), { recursive: true });
    await writeFile(path, body, { encoding: "utf8", mode: 0o600 });
    await chmod(path, 0o600);
  });
  await saveQueue;
}

function cookiesFor(
  jar: CookieJar,
  host: string,
  cookieEnv?: string,
): HostCookies {
  return mergeCookies(jar[host]?.cookies ?? {}, envCookies(cookieEnv));
}

function storeCookies(jar: CookieJar, host: string, extra: HostCookies): void {
  const current = jar[host] ?? { cookies: {} };
  jar[host] = {
    ...current,
    cookies: mergeCookies(current.cookies, extra),
  };
}

function absorbSetCookie(jar: CookieJar, host: string, res: Response): void {
  const extra: HostCookies = {};
  for (const line of res.headers.getSetCookie?.() ?? []) {
    const parsed = parseSetCookie(line);
    if (parsed) extra[parsed.name] = parsed.value;
  }
  if (Object.keys(extra).length) storeCookies(jar, host, extra);
}

interface FlareSolution {
  html: string;
  cookies: HostCookies;
  userAgent?: string;
}

async function flareSolverrGet(url: string): Promise<FlareSolution | null> {
  const endpoint = flareUrl();
  if (!endpoint) return null;
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cmd: "request.get", url, maxTimeout: 60_000 }),
      signal: AbortSignal.timeout(70_000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      status?: string;
      solution?: {
        response?: string;
        userAgent?: string;
        cookies?: Array<{ name?: string; value?: string }>;
      };
    };
    if (data.status !== "ok" || !data.solution?.response) return null;
    const cookies: HostCookies = {};
    for (const c of data.solution.cookies ?? []) {
      if (c.name && c.value) cookies[c.name] = c.value;
    }
    return {
      html: data.solution.response,
      cookies,
      userAgent: data.solution.userAgent,
    };
  } catch {
    return null;
  }
}

/** Fetch protected HTML, reusing cookies or a local FlareSolverr session. */
export async function fetchProtectedText(
  url: string,
  init?: RequestInit,
  cookieEnv?: string,
): Promise<string> {
  const host = new URL(url).hostname;
  const jar = await loadJar();
  const cookie = serializeCookies(cookiesFor(jar, host, cookieEnv));

  const res = await fetch(url, {
    ...init,
    headers: {
      "User-Agent": jar[host]?.userAgent ?? UA,
      Accept: "text/html,application/xhtml+xml,application/json",
      ...(cookie ? { Cookie: cookie } : {}),
      ...(init?.headers ?? {}),
    },
    signal: init?.signal ?? AbortSignal.timeout(30_000),
  });
  absorbSetCookie(jar, host, res);
  const html = await res.text();

  if (!isBotChallenge(html, res.status)) {
    await saveJar(jar);
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return html;
  }

  const solved = await flareSolverrGet(url);
  if (solved && !isBotChallenge(solved.html)) {
    storeCookies(jar, host, solved.cookies);
    if (solved.userAgent) jar[host].userAgent = solved.userAgent;
    await saveJar(jar);
    return solved.html;
  }

  await saveJar(jar);
  throw new Error(`Bot protection challenge on ${host}`);
}

export function fetchAnnaText(url: string, init?: RequestInit): Promise<string> {
  return fetchProtectedText(url, init, "ANNAS_COOKIE");
}
