import { useRef, useState } from "react";
import { searchAll } from "../../sources/registry.js";
import { mergeResults, sortResults } from "../../sources/merge.js";
import { mirrorFromEvent, upsertMirror } from "../../sources/health.js";
import type { BookResult, MirrorHealth, SearchEvent } from "../../sources/types.js";
import type { Config } from "../../config/config.js";

export function useConcurrentSearch(
  config: Config,
  preferredFormat?: string,
  preferredLang?: string,
): {
  search: (query: string, append?: boolean) => void;
  searching: boolean;
  results: BookResult[];
  mirrors: MirrorHealth[];
  reset: () => void;
} {
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<BookResult[]>([]);
  const [mirrors, setMirrors] = useState<MirrorHealth[]>([]);
  const collected = useRef<BookResult[]>([]);

  const search = (query: string, append = false) => {
    if (!append) {
      collected.current = [];
      setResults([]);
      setMirrors([
        { source: "anna", host: "*", state: "checking" },
        { source: "libgen", host: "*", state: "checking" },
      ]);
    }
    setSearching(true);

    const opts = {
      limit: 30,
      format: preferredFormat || config.preferredFormat,
      lang: preferredLang || config.preferredLang,
      annaBaseUrl: config.annaBaseUrl,
      annaMirrors: config.annaMirrors,
      libgenBaseUrl: config.libgenBaseUrl,
      libgenMirrors: config.libgenMirrors,
    };

    void searchAll(query, opts, (event: SearchEvent) => {
      if (event.type === "result" && event.result) {
        collected.current.push(event.result);
        setResults(sortResults(mergeResults(collected.current), opts.format));
      }
      const mirror = mirrorFromEvent(event);
      if (mirror) setMirrors((prev) => upsertMirror(prev, mirror));
    }, config).finally(() => {
      setResults(sortResults(mergeResults(collected.current), opts.format));
      setSearching(false);
    });
  };

  const reset = () => {
    collected.current = [];
    setResults([]);
    setMirrors([]);
    setSearching(false);
  };

  return { search, searching, results, mirrors, reset };
}
