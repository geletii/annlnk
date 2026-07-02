export type DownloadStatus = "queued" | "resolving" | "downloading" | "paused" | "completed" | "failed";

import type { SourceId } from "../sources/types.js";

export interface QueueItem {
  id: string;
  md5: string;
  title: string;
  author: string;
  format: string;
  sources: SourceId[];
  detailUrl?: string;
  dir: string;
  status: DownloadStatus;
  progress: number;
  totalBytes: number;
  downloadedBytes: number;
  speed: number;
  eta?: number;
  error?: string;
  resolveMethod?: string;
  filePath?: string;
  addedAt: number;
}

export interface HistoryItem {
  id: string;
  md5: string;
  title: string;
  author: string;
  format: string;
  dir: string;
  filePath: string;
  sizeBytes: number;
  completedAt: number;
}
