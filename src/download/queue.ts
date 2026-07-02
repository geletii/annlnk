import { EventEmitter } from "node:events";
import { mkdir } from "node:fs/promises";
import type { BookResult } from "../sources/types.js";
import type { Config } from "../config/config.js";
import { resolveDownloadUrl } from "../resolve/chain.js";
import { buildDestPath, clearDownloadArtifacts, downloadFile } from "./engine.js";
import { saveQueue, saveQueueSync, saveHistory, saveHistorySync, loadHistory } from "./persist.js";
import type { HistoryItem, QueueItem } from "./types.js";

const HISTORY_MAX = 200;
const POLL_MS = 400;

export class DownloadQueue extends EventEmitter {
  private items = new Map<string, QueueItem>();
  private history: HistoryItem[] = [];
  private config: Config;
  private poll: ReturnType<typeof setInterval> | null = null;
  private activeJob: string | null = null;
  private abort: AbortController | null = null;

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
      this.pump();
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
    this.pump();
    this.changed();
    void this.persist();
  }

  pause(id: string): void {
    const it = this.items.get(id);
    if (!it || it.status !== "downloading") return;
    this.abort?.abort();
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
    this.pump();
    this.changed();
    void this.persist();
  }

  cancel(id: string): void {
    const it = this.items.get(id);
    if (!it) return;
    if (this.activeJob === id) this.abort?.abort();
    this.items.delete(id);
    this.changed();
    void this.persist();
  }

  retry(id: string): void {
    const it = this.items.get(id);
    if (!it || it.status !== "failed") return;
    const dest = buildDestPath(it.dir, it.title, it.author, it.format);
    void clearDownloadArtifacts(dest);
    it.status = "queued";
    it.error = undefined;
    it.progress = 0;
    this.pump();
    this.changed();
    void this.persist();
  }

  private pump(): void {
    if (this.activeJob) return;
    const next = [...this.items.values()].find((i) => i.status === "queued");
    if (!next) {
      this.stopPoll();
      return;
    }
    void this.runJob(next);
  }

  private async runJob(item: QueueItem): Promise<void> {
    this.activeJob = item.id;
    this.abort = new AbortController();
    this.ensurePoll();

    try {
      item.status = "resolving";
      this.changed();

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
      item.resolveMethod = resolved.method;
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
        this.abort.signal,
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
      if (this.abort?.signal.aborted) {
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
      this.activeJob = null;
      this.abort = null;
      this.changed();
      void this.persist();
      this.pump();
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
    this.abort?.abort();
    this.persistSync();
    this.stopPoll();
  }
}
