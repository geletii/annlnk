import { homedir } from "node:os";
import { join } from "node:path";

export function normalizeDownloadDir(raw: string): string | null {
  const trimmed = raw.trim().replace(/^~(?=\/|$)/, homedir());
  if (!trimmed) return null;
  return trimmed;
}
