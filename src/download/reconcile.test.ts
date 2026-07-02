import { describe, expect, it } from "vitest";
import { reconcileQueue } from "./reconcile.js";
import type { QueueItem } from "./types.js";

describe("reconcileQueue", () => {
  it("resets in-flight items to queued", () => {
    const items: QueueItem[] = [
      {
        id: "1",
        md5: "1",
        title: "T",
        author: "A",
        format: "pdf",
        sources: ["libgen"],
        dir: "/tmp",
        status: "downloading",
        progress: 50,
        totalBytes: 100,
        downloadedBytes: 50,
        speed: 10,
        addedAt: 1,
      },
    ];
    const out = reconcileQueue(items);
    expect(out[0].status).toBe("queued");
    expect(out[0].speed).toBe(0);
  });

  it("drops failed items from persisted queue", () => {
    const items: QueueItem[] = [
      {
        id: "1",
        md5: "1",
        title: "Bad",
        author: "A",
        format: "pdf",
        sources: ["libgen"],
        dir: "/tmp",
        status: "failed",
        progress: 0,
        totalBytes: 0,
        downloadedBytes: 0,
        speed: 0,
        error: "HTTP 503",
        addedAt: 1,
      },
      {
        id: "2",
        md5: "2",
        title: "Ok",
        author: "A",
        format: "pdf",
        sources: ["libgen"],
        dir: "/tmp",
        status: "paused",
        progress: 0,
        totalBytes: 0,
        downloadedBytes: 0,
        speed: 0,
        addedAt: 2,
      },
    ];
    const out = reconcileQueue(items);
    expect(out).toHaveLength(1);
    expect(out[0].id).toBe("2");
  });
});
