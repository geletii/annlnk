import { createContext, useContext } from "react";
import type { Config } from "../config/config.js";
import type { DownloadQueue } from "../download/queue.js";
import type { BookResult, MirrorHealth } from "../sources/types.js";
import type { Section } from "./keymap.js";

export interface Store {
  config: Config;
  setConfig: (c: Config) => void;
  queue: DownloadQueue;
  query: string;
  setQuery: (q: string) => void;
  submitQuery: (q: string) => void;
  results: BookResult[];
  setResults: (r: BookResult[]) => void;
  appendResults: (r: BookResult[]) => void;
  searching: boolean;
  setSearching: (v: boolean) => void;
  mirrors: MirrorHealth[];
  selectedIndex: number;
  setSelectedIndex: (i: number) => void;
  editingQuery: boolean;
  section: Section;
  setSection: (s: Section) => void;
  downloadFocus: number;
  setDownloadFocus: (i: number) => void;
  notice: string | null;
  setNotice: (n: string | null) => void;
  startDownload: (book: BookResult) => void;
  quitAll: () => void;
  listRows: number;
  contentWidth: number;
  preferredFormat?: string;
  preferredLang?: string;
  tick: number;
}

export const StoreContext = createContext<Store | null>(null);

export function useStore(): Store {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("StoreContext missing");
  return ctx;
}
