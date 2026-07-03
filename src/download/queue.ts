import { EventEmitter } from "node:events";
import { mkdir } from "node:fs/promises";
import type { BookResult } from "../sources/types.js";
import type { Config } from "../config/config.js";
import { resolveDownloadUrl, type ResolveResult } from "../resolve/chain.js";
import { buildDestPath, clearDownloadArtifacts, downloadFile } from "./engine.js";
import { saveQueue, saveQueueSync, saveHistory, saveHistorySync, loadHistory } from "./persist.js";
import type { HistoryItem, QueueItem } from "./types.js";

const HISTORY_MAX = 200;
const POLL_MS = 400;
/** How many links to resolve in parallel. Downloads still run one at a time. */
const RESOLVE_CONCURRENCY = 4;

export class DownloadQueue extends EventEmitter {
  private items = new Map<string, QueueItem>();
  private history: HistoryItem[] = [];
  private config: Config;
  private poll: ReturnType<typeof setInterval> | null = null;
  // Multiple links may resolve concurrently; only one file downloads at a time.
  private resolving = new Set<string>();
  private resolved = new Map<string, ResolveResult>();
  private activeDownload: string | null = null;
  private downloadAbort: AbortController | null = null;

  constructor(config: Config) {
    super();
    this.config = config;
  }

  setConfig(config: Config): void {
    this.config = config;
  }

  getItems(): QueueItem[] {
    return [...this.items.values()].sort((a, b) => b.addedAt - a.addedAt);
  }

  getHistory(): HistoryItem[] {
    return this.history;
  }

  has(id: string): boolean {
    return this.items.has(id);
  }

  async restoreHistory(): Promise<void> {
    this.history = (await loadHistory()).slice(0, HISTORY_MAX);
  }

  restore(items: QueueItem[]): void {
    this.items.clear();
    for (const raw of items) {
      this.items.set(raw.id, raw);
    }
    if ([...this.items.values()].some((i) => i.status === "queued")) {
      this.schedule();
    }
    this.changed();
    void this.persist();
  }

  add(book: BookResult, dir: string): void {
    for (const [id, it] of this.items) {
      if (it.status === "failed") this.items.delete(id);
    }

    const existing = this.items.get(book.id);
    if (existing && existing.status !== "failed") return;

    const item: QueueItem = {
      id: book.id,
      md5: book.md5,
      title: book.title,
      author: book.author,
      format: book.format,
      sources: [...book.sources],
      detailUrl: book.detailUrl,
      dir,
      status: "queued",
      progress: 0,
      totalBytes: book.sizeBytes,
      downloadedBytes: 0,
      speed: 0,
      addedAt: Date.now(),
    };
    this.items.set(item.id, item);
    this.schedule();
    this.changed();
    void this.persist();
  }

  pause(id: string): void {
    const it = this.items.get(id);
    if (!it || it.status !== "downloading") return;
    if (this.activeDownload === id) this.downloadAbort?.abort();
    it.status = "paused";
    it.speed = 0;
    it.eta = undefined;
    this.changed();
    void this.persist();
  }

  resume(id: string): void {
    const it = this.items.get(id);
    if (!it || it.status !== "paused") return;
    it.status = "queued";
    this.schedule();
    this.changed();
    void this.persist();
  }

  cancel(id: string): void {
    const it = this.items.get(id);
    if (!it) return;
    if (this.activeDownload === id) this.downloadAbort?.abort();
    this.resolved.delete(id);
    this.items.delete(id);
    this.changed();
    void this.persist();
  }

  retry(id: string): void {
    const it = this.items.get(id);
    if (!it || it.status !== "failed") return;
    const dest = buildDestPath(it.dir, it.title, it.author, it.format);
    void clearDownloadArtifacts(dest);
    this.resolved.delete(id);
    it.status = "queued";
    it.error = undefined;
    it.progress = 0;
    this.schedule();
    this.changed();
    void this.persist();
  }

  /**
   * Drive the queue: keep several link resolutions in flight at once, but only
   * ever run a single file download so bandwidth and progress stay clean.
   */
  private schedule(): void {
    if (!this.activeDownload) {
      const ready = [...this.items.values()]
        .filter((i) => i.status === "queued" && this.resolved.has(i.id))
        .sort((a, b) => a.addedAt - b.addedAt)[0];
      if (ready) void this.runDownload(ready);
    }

    while (this.resolving.size < RESOLVE_CONCURRENCY) {
      const next = [...this.items.values()]
        .filter(
          (i) =>
            i.status === "queued" &&
            !this.resolved.has(i.id) &&
            !this.resolving.has(i.id),
        )
        .sort((a, b) => a.addedAt - b.addedAt)[0];
      if (!next) break;
      void this.runResolve(next);
    }

    if (!this.activeDownload && this.resolving.size === 0 && this.resolved.size === 0) {
      this.stopPoll();
    }
  }

  private async runResolve(item: QueueItem): Promise<void> {
    this.resolving.add(item.id);
    item.status = "resolving";
    this.ensurePoll();
    this.changed();

    try {
      await mkdir(item.dir, { recursive: true });
      const resolved = await resolveDownloadUrl({
        config: this.config,
        book: {
          id: item.id,
          md5: item.md5,
          title: item.title,
          author: item.author,
          format: item.format,
          sizeBytes: item.totalBytes,
          sources: item.sources,
          detailUrl: item.detailUrl,
        },
      });
      const current = this.items.get(item.id);
      if (!current) return; // cancelled while resolving
      current.resolveMethod = resolved.method;
      current.status = "queued"; // resolved, now waiting for the download slot
      this.resolved.set(current.id, resolved);
    } catch (err) {
      const current = this.items.get(item.id);
      if (current) {
        for (const [id, it] of this.items) {
          if (it.status === "failed" && id !== current.id) this.items.delete(id);
        }
        current.status = "failed";
        current.error = err instanceof Error ? err.message : String(err);
        current.speed = 0;
        current.progress = 0;
      }
    } finally {
      this.resolving.delete(item.id);
      this.changed();
      void this.persist();
      this.schedule();
    }
  }

  private async runDownload(item: QueueItem): Promise<void> {
    this.activeDownload = item.id;
    const resolved = this.resolved.get(item.id);
    this.resolved.delete(item.id);
    if (!resolved) {
      this.activeDownload = null;
      this.schedule();
      return;
    }

    const abort = new AbortController();
    this.downloadAbort = abort;
    this.ensurePoll();

    try {
      const dest = buildDestPath(item.dir, item.title, item.author, item.format);

      item.status = "downloading";
      this.changed();

      const result = await downloadFile(
        resolved.url,
        dest,
        (p) => {
          item.downloadedBytes = p.downloaded;
          if (p.total) item.totalBytes = p.total;
          item.speed = p.speed;
          item.progress = p.total ? Math.min(100, Math.round((p.downloaded / p.total) * 100)) : 0;
          if (p.speed > 0 && p.total > p.downloaded) {
            item.eta = (p.total - p.downloaded) / p.speed;
          }
          this.changed();
        },
        abort.signal,
        {
          referer: resolved.referer,
          format: item.format,
          expectedMinBytes: resolved.expectedBytes,
        },
      );

      item.filePath = result.path;
      item.status = "completed";
      item.progress = 100;
      item.totalBytes = result.size;
      item.downloadedBytes = result.size;
      item.speed = 0;

      this.recordHistory(item);
      this.items.delete(item.id);
      this.emit("completed", item.title);
    } catch (err) {
      if (abort.signal.aborted) {
        const it = this.items.get(item.id);
        if (it && it.status !== "paused") {
          it.status = "paused";
        }
      } else {
        for (const [id, it] of this.items) {
          if (it.status === "failed" && id !== item.id) this.items.delete(id);
        }
        item.status = "failed";
        item.error = err instanceof Error ? err.message : String(err);
        item.speed = 0;
        item.progress = 0;
        const dest = buildDestPath(item.dir, item.title, item.author, item.format);
        await clearDownloadArtifacts(dest);
      }
    } finally {
      if (this.activeDownload === item.id) {
        this.activeDownload = null;
        this.downloadAbort = null;
      }
      this.changed();
      void this.persist();
      this.schedule();
    }
  }

  private recordHistory(it: QueueItem): void {
    if (!it.filePath) return;
    const rec: HistoryItem = {
      id: it.id,
      md5: it.md5,
      title: it.title,
      author: it.author,
      format: it.format,
      dir: it.dir,
      filePath: it.filePath,
      sizeBytes: it.totalBytes,
      completedAt: Date.now(),
    };
    this.history = [rec, ...this.history.filter((h) => h.id !== it.id)].slice(0, HISTORY_MAX);
    void saveHistory(this.history).catch(() => {});
  }

  private ensurePoll(): void {
    if (this.poll) return;
    this.poll = setInterval(() => this.changed(), POLL_MS);
    this.poll.unref();
  }

  private stopPoll(): void {
    if (this.poll) {
      clearInterval(this.poll);
      this.poll = null;
    }
  }

  private changed(): void {
    this.emit("update");
  }

  private itemsToPersist(): QueueItem[] {
    return this.getItems().filter((it) => it.status !== "failed");
  }

  private async persist(): Promise<void> {
    await saveQueue(this.itemsToPersist()).catch(() => {});
  }

  persistSync(): void {
    saveQueueSync(this.itemsToPersist());
    saveHistorySync(this.history);
  }

  suspend(): void {
    this.downloadAbort?.abort();
    this.persistSync();
    this.stopPoll();
  }
}
