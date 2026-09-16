export function parseCookieHeader(header: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of header.split(";")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const name = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim();
    if (name) out[name] = value;
  }
  return out;
}

export function parseSetCookie(setCookie: string): { name: string; value: string } | null {
  const first = setCookie.split(";", 1)[0]?.trim() ?? "";
  const eq = first.indexOf("=");
  if (eq <= 0) return null;
  const name = first.slice(0, eq).trim();
  const value = first.slice(eq + 1).trim();
  if (!name) return null;
  return { name, value };
}

export function serializeCookies(cookies: Record<string, string>): string {
  return Object.entries(cookies)
    .filter(([name, value]) => name && value)
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");
}

export function mergeCookies(
  base: Record<string, string>,
  extra: Record<string, string>,
): Record<string, string> {
  return { ...base, ...extra };
}

export function isDdgChallenge(html: string, status?: number): boolean {
  return (
    /<title>\s*DDoS-Guard\s*<\/title>/i.test(html) ||
    /ddos-guard\/js-challenge/i.test(html) ||
    (status === 403 && /ddos-guard/i.test(html))
  );
}

export function isBotChallenge(html: string, status?: number): boolean {
  if (isDdgChallenge(html, status)) return true;
  return (
    /cf-chl-|cdn-cgi\/challenge-platform|cloudflare ray id/i.test(html) ||
    /<title>\s*(?:Just a moment|Attention Required)[^<]*<\/title>/i.test(html) ||
    ((status === 403 || status === 503) && /cloudflare/i.test(html))
  );
}
