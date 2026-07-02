import { mkdir } from "node:fs/promises";
import { writeFileAtomic, readJsonFile } from "../util/atomic.js";
import { queuePath, historyPath, stateDir } from "../config/paths.js";
import type { QueueItem } from "./types.js";
import type { HistoryItem } from "./types.js";

export async function saveQueue(items: QueueItem[]): Promise<void> {
  await mkdir(stateDir(), { recursive: true });
  writeFileAtomic(queuePath(), JSON.stringify(items, null, 2));
}

export function saveQueueSync(items: QueueItem[]): void {
  writeFileAtomic(queuePath(), JSON.stringify(items, null, 2));
}

export async function loadQueue(): Promise<QueueItem[]> {
  return readJsonFile<QueueItem[]>(queuePath(), []);
}

export async function saveHistory(items: HistoryItem[]): Promise<void> {
  await mkdir(stateDir(), { recursive: true });
  writeFileAtomic(historyPath(), JSON.stringify(items, null, 2));
}

export function saveHistorySync(items: HistoryItem[]): void {
  writeFileAtomic(historyPath(), JSON.stringify(items, null, 2));
}

export async function loadHistory(): Promise<HistoryItem[]> {
  return readJsonFile<HistoryItem[]>(historyPath(), []);
}
