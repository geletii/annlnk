import type { MirrorHealth, SearchEvent, SearchOptions, SourceId } from "./types.js";

const SOURCE_ORDER: SourceId[] = ["anna", "libgen"];
const SOURCE_LABEL: Record<SourceId, string> = { anna: "AA", libgen: "LG" };

export function shortHost(host: string): string {
  const h = host.replace(/^https?:\/\//, "").toLowerCase();
  if (!h || h === "*") return "";
  const parts = h.split(".").filter(Boolean);
  return parts.at(-1) ?? h;
}

export function errorBrief(error?: string): string {
  if (!error) return "down";
  if (/ddos-guard/i.test(error)) return "DDoS-Guard";
  if (/bot protection/i.test(error)) return "protected";
  const http = error.match(/HTTP (\d+)/i);
  if (http) return `HTTP ${http[1]}`;
  if (/timeout|aborted/i.test(error)) return "timeout";
  if (/ENOTFOUND|nodename|getaddrinfo|ECONNREFUSED/i.test(error)) return "DNS";
  return "down";
}

export interface HealthGroup {
  id: SourceId;
  label: string;
  state: "checking" | "up" | "down" | "mixed";
  detail: string;
}

export function groupMirrorHealth(mirrors: MirrorHealth[]): HealthGroup[] {
  const groups: HealthGroup[] = [];
  for (const id of SOURCE_ORDER) {
    const items = mirrors.filter((m) => m.source === id);
    if (!items.length) continue;
    const real = items.filter((m) => m.host && m.host !== "*");
    const checking = items.some((m) => m.state === "checking");

    if (!real.length) {
      groups.push({
        id,
        label: SOURCE_LABEL[id],
        state: checking ? "checking" : "down",
        detail: "",
      });
      continue;
    }

    const up = real.filter((m) => m.state === "up");
    const down = real.filter((m) => m.state === "down");
    const pending = real.filter((m) => m.state === "checking");

    if (pending.length && !up.length && !down.length) {
      groups.push({ id, label: SOURCE_LABEL[id], state: "checking", detail: "" });
      continue;
    }

    if (up.length && !down.length && !pending.length) {
      groups.push({
        id,
        label: SOURCE_LABEL[id],
        state: "up",
        detail: uniqueShort(up.map((m) => m.host), 1),
      });
      continue;
    }

    if (down.length && !up.length) {
      groups.push({
        id,
        label: SOURCE_LABEL[id],
        state: pending.length ? "checking" : "down",
        detail: majorityBrief(down),
      });
      continue;
    }

    const bits = [
      up.length ? `✓ ${uniqueShort(up.map((m) => m.host), 1)}` : "",
      down.length ? `✗ ${uniqueShort(down.map((m) => m.host), 2)}` : "",
    ].filter(Boolean);
    groups.push({
      id,
      label: SOURCE_LABEL[id],
      state: pending.length ? "checking" : "mixed",
      detail: bits.join("  "),
    });
  }
  return groups;
}

function uniqueShort(hosts: string[], cap = 3): string {
  return [...new Set(hosts.map(shortHost).filter(Boolean))].slice(0, cap).join(" ");
}

function majorityBrief(down: MirrorHealth[]): string {
  const counts = new Map<string, number>();
  for (const m of down) {
    const brief = errorBrief(m.error);
    counts.set(brief, (counts.get(brief) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "down";
}

export function formatHealthLine(mirrors: MirrorHealth[]): string {
  return groupMirrorHealth(mirrors)
    .map((g) => {
      const mark =
        g.state === "up" ? "✓" : g.state === "checking" ? "…" : g.state === "mixed" ? "" : "✗";
      return [g.label, mark, g.detail].filter(Boolean).join(" ");
    })
    .join("  ·  ");
}

export function emitMirror(
  opts: SearchOptions | undefined,
  health: MirrorHealth,
): void {
  opts?.onEvent?.({
    type: "mirror",
    source: health.source,
    host: health.host,
    state: health.state,
    error: health.error,
  });
}

export function upsertMirror(list: MirrorHealth[], next: MirrorHealth): MirrorHealth[] {
  const base =
    next.host !== "*"
      ? list.filter((m) => !(m.source === next.source && m.host === "*"))
      : list;
  const i = base.findIndex((m) => m.source === next.source && m.host === next.host);
  if (i === -1) return [...base, next];
  const copy = base.slice();
  copy[i] = next;
  return copy;
}

export function mirrorFromEvent(event: SearchEvent): MirrorHealth | null {
  if (event.type !== "mirror" || !event.source || !event.state) return null;
  return {
    source: event.source,
    host: event.host ?? "*",
    state: event.state,
    error: event.error,
  };
}
