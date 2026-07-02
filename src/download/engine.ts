import { closeSync, existsSync, openSync, readSync, statSync } from "node:fs";
import { mkdir, open, rename, unlink } from "node:fs/promises";
import { dirname, join } from "node:path";
import { sanitizeFilename } from "../util/format.js";

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export interface DownloadProgress {
  downloaded: number;
  total: number;
  speed: number;
}

export interface DownloadOptions {
  referer?: string;
  format?: string;
  expectedMinBytes?: number;
}

function validateBookFile(path: string, format?: string, expectedMinBytes?: number): void {
  const size = statSync(path).size;
  if (size < 4096) {
    throw new Error(`Downloaded file is too small (${size} bytes) — likely not a book`);
  }
  if (expectedMinBytes && expectedMinBytes > 16_384 && size < expectedMinBytes * 0.25) {
    throw new Error(
      `Downloaded file is too small (${size} bytes, expected ~${expectedMinBytes})`,
    );
  }

  const fd = openSync(path, "r");
  const buf = Buffer.alloc(8);
  readSync(fd, buf, 0, 8, 0);
  closeSync(fd);

  const head = buf.toString("utf8").trimStart();
  if (head.startsWith("<!") || head.toLowerCase().startsWith("<!doctype")) {
    throw new Error("Downloaded an HTML page instead of a book file");
  }

  const fmt = format?.toLowerCase();
  if (fmt === "epub" && !(buf[0] === 0x50 && buf[1] === 0x4b)) {
    throw new Error("File is not a valid EPUB (corrupt or wrong content)");
  }
  if (fmt === "pdf" && !head.startsWith("%PDF")) {
    throw new Error("File is not a valid PDF (corrupt or wrong content)");
  }
}

export async function downloadFile(
  url: string,
  destPath: string,
  onProgress?: (p: DownloadProgress) => void,
  signal?: AbortSignal,
  options: DownloadOptions = {},
): Promise<{ path: string; size: number }> {
  await mkdir(dirname(destPath), { recursive: true });

  const partPath = `${destPath}.part`;
  let startAt = 0;
  if (existsSync(partPath)) {
    startAt = statSync(partPath).size;
  }

  const headers: Record<string, string> = { "User-Agent": UA };
  if (options.referer) headers.Referer = options.referer;
  if (startAt > 0) headers.Range = `bytes=${startAt}-`;

  const res = await fetch(url, { headers, redirect: "follow", signal });
  if (!res.ok && res.status !== 206) {
    throw new Error(`Download failed: HTTP ${res.status}`);
  }

  // Server ignored Range — start over instead of appending a full file to a partial.
  if (startAt > 0 && res.status === 200) {
    startAt = 0;
    if (existsSync(partPath)) await unlink(partPath).catch(() => {});
  }

  const contentLength = parseInt(res.headers.get("content-length") ?? "0", 10);
  const total =
    res.status === 206 && startAt > 0
      ? startAt + contentLength
      : contentLength || options.expectedMinBytes || 0;

  const writePath = partPath;
  const file = await open(writePath, startAt > 0 ? "a" : "w");
  const reader = res.body?.getReader();
  if (!reader) throw new Error("No response body");

  let downloaded = startAt;
  let lastTick = Date.now();
  let lastBytes = downloaded;
  let speed = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      await file.write(value);
      downloaded += value.length;

      const now = Date.now();
      if (now - lastTick >= 500) {
        speed = ((downloaded - lastBytes) / (now - lastTick)) * 1000;
        lastBytes = downloaded;
        lastTick = now;
        onProgress?.({ downloaded, total: total || downloaded, speed });
      }
    }
  } finally {
    await file.close();
  }

  if (existsSync(destPath)) await unlink(destPath).catch(() => {});
  await rename(partPath, destPath);

  validateBookFile(destPath, options.format, options.expectedMinBytes);

  onProgress?.({ downloaded, total: downloaded, speed: 0 });
  return { path: destPath, size: downloaded };
}

export function buildDestPath(
  dir: string,
  title: string,
  author: string,
  format: string,
): string {
  const ext = format && format !== "unknown" ? `.${format}` : "";
  const name = sanitizeFilename(`${author} - ${title}${ext}`);
  return join(dir, name);
}

export async function clearDownloadArtifacts(destPath: string): Promise<void> {
  await unlink(destPath).catch(() => {});
  await unlink(`${destPath}.part`).catch(() => {});
}
