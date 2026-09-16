export type SourceId = "anna" | "libgen";

export interface BookResult {
  id: string;
  md5: string;
  title: string;
  author: string;
  format: string;
  sizeBytes: number;
  language?: string;
  year?: number;
  sources: SourceId[];
  detailUrl?: string;
}

export interface SearchSource {
  id: SourceId;
  label: string;
  search(query: string, opts?: SearchOptions): Promise<BookResult[]>;
}

export type MirrorState = "checking" | "up" | "down";

export interface MirrorHealth {
  source: SourceId;
  host: string;
  state: MirrorState;
  error?: string;
}

export interface SearchOptions {
  limit?: number;
  format?: string;
  lang?: string;
  annaBaseUrl?: string;
  annaMirrors?: string[];
  libgenBaseUrl?: string;
  libgenMirrors?: string[];
  onEvent?: (event: SearchEvent) => void;
}

export interface SearchEvent {
  type: "result" | "source_done" | "source_error" | "mirror";
  source?: SourceId;
  result?: BookResult;
  error?: string;
  host?: string;
  state?: MirrorState;
}
