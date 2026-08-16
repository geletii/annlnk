import { annaSource } from "./anna.js";
import { libgenSource } from "./libgen.js";
import { mergeResults, sortResults } from "./merge.js";
import type { Config } from "../config/config.js";
import type { BookResult, SearchEvent, SearchOptions, SearchSource, SourceId } from "./types.js";

const CORE_SOURCES: SearchSource[] = [annaSource, libgenSource];

const SOURCE_LABELS: Record<SourceId, string> = {
  anna: "Anna's Archive",
  libgen: "LibGen",
};

export function getSource(id: SourceId): SearchSource | undefined {
  return CORE_SOURCES.find((s) => s.id === id);
}

export function sourceLabel(id: SourceId): string {
  return SOURCE_LABELS[id] ?? id;
}

export async function searchAll(
  query: string,
  opts: SearchOptions = {},
  onEvent?: (event: SearchEvent) => void,
  _config?: Config,
): Promise<BookResult[]> {
  const collected: BookResult[] = [];
  const sourceOpts: SearchOptions = {
    ...opts,
    onEvent: (event) => {
      opts.onEvent?.(event);
      onEvent?.(event);
    },
  };

  await Promise.allSettled(
    CORE_SOURCES.map(async (source) => {
      try {
        const results = await source.search(query, sourceOpts);
        for (const result of results) {
          collected.push(result);
          onEvent?.({ type: "result", source: source.id, result });
        }
        onEvent?.({ type: "source_done", source: source.id });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        onEvent?.({ type: "source_error", source: source.id, error: msg });
      }
    }),
  );

  const merged = mergeResults(collected);
  return sortResults(merged, opts.format);
}

export { CORE_SOURCES };
