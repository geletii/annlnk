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

export interface SearchOptions {
  limit?: number;
  format?: string;
  lang?: string;
  annaBaseUrl?: string;
  annaMirrors?: string[];
  libgenBaseUrl?: string;
}

export interface SearchEvent {
  type: "result" | "source_done" | "source_error";
  source?: SourceId;
  result?: BookResult;
  error?: string;
}
