import type { QueueItem } from "./types.js";

export function reconcileQueue(items: QueueItem[]): QueueItem[] {
  return items
    .filter((it) => it.status !== "failed")
    .map((it) => {
      if (it.status === "downloading" || it.status === "resolving") {
        return { ...it, status: "queued" as const, speed: 0, eta: undefined };
      }
      return it;
    });
}
