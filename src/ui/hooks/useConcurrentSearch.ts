import { useRef, useState } from "react";
import { searchAll } from "../../sources/registry.js";
import { mergeResults, sortResults } from "../../sources/merge.js";
import type { BookResult, SearchEvent } from "../../sources/types.js";
import type { Config } from "../../config/config.js";

export function useConcurrentSearch(
  config: Config,
  preferredFormat?: string,
  preferredLang?: string,
): {
  search: (query: string, append?: boolean) => void;
  searching: boolean;
  results: BookResult[];
  reset: () => void;
} {
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<BookResult[]>([]);
  const collected = useRef<BookResult[]>([]);

  const search = (query: string, append = false) => {
    if (!append) {
      collected.current = [];
      setResults([]);
    }
    setSearching(true);

    const opts = {
      limit: 30,
      format: preferredFormat || config.preferredFormat,
      lang: preferredLang || config.preferredLang,
      annaBaseUrl: config.annaBaseUrl,
      annaMirrors: config.annaMirrors,
      libgenBaseUrl: config.libgenBaseUrl,
    };

    void searchAll(query, opts, (event: SearchEvent) => {
      if (event.type === "result" && event.result) {
        collected.current.push(event.result);
        setResults(sortResults(mergeResults(collected.current), opts.format));
      }
    }, config).finally(() => {
      setResults(sortResults(mergeResults(collected.current), opts.format));
      setSearching(false);
    });
  };

  const reset = () => {
    collected.current = [];
    setResults([]);
    setSearching(false);
  };

  return { search, searching, results, reset };
}
