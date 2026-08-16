import { mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import React from "react";
import { render } from "ink-testing-library";
import { Box } from "ink";
import { StoreContext, type Store } from "../src/ui/store.js";
import { Logo } from "../src/ui/components/Logo.js";
import { Rule } from "../src/ui/components/Rule.js";
import { Footer } from "../src/ui/components/Footer.js";
import { Sidebar, RAIL_WIDTH } from "../src/ui/components/Sidebar.js";
import { SearchBox } from "../src/ui/components/SearchBox.js";
import { Results } from "../src/ui/components/Results.js";
import { MirrorHealth } from "../src/ui/components/MirrorHealth.js";
import { Downloads } from "../src/ui/components/Downloads.js";
import { Splash } from "../src/ui/views/Splash.js";
import { ansiToSvg, type AnsiToSvgOptions } from "./ansi-to-svg.js";
import type { Config } from "../src/config/config.js";
import type { DownloadQueue } from "../src/download/queue.js";
import type { HistoryItem, QueueItem } from "../src/download/types.js";
import type { BookResult, MirrorHealth as MirrorHealthItem } from "../src/sources/types.js";

const COLS = 80;
const CONTENT_WIDTH = Math.max(40, COLS - RAIL_WIDTH - 2);
const RULE_WIDTH = Math.max(10, COLS - 2);
const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "preview");
mkdirSync(OUT_DIR, { recursive: true });

const NOW_MS = Date.now();

const RESULTS: BookResult[] = [
  {
    id: "dune-aa",
    md5: "abc1",
    title: "Dune",
    author: "Frank Herbert",
    format: "epub",
    sizeBytes: 1.2e6,
    sources: ["anna"],
  },
  {
    id: "dune-lg",
    md5: "abc2",
    title: "Dune",
    author: "Frank Herbert",
    format: "pdf",
    sizeBytes: 4.8e6,
    sources: ["libgen"],
  },
  {
    id: "cod-aa",
    md5: "abc3",
    title: "Children of Dune",
    author: "Frank Herbert",
    format: "epub",
    sizeBytes: 980_000,
    sources: ["anna"],
  },
  {
    id: "dm-lg",
    md5: "abc4",
    title: "Dune Messiah",
    author: "Frank Herbert",
    format: "mobi",
    sizeBytes: 760_000,
    sources: ["libgen"],
  },
];

const DOWNLOADS: QueueItem[] = [
  {
    id: "dune-dl",
    md5: "abc1",
    title: "Dune",
    author: "Frank Herbert",
    format: "epub",
    sources: ["anna"],
    dir: "~/Downloads/books",
    status: "downloading",
    progress: 68,
    totalBytes: 1.2e6,
    downloadedBytes: 816_000,
    speed: 2.1e6,
    eta: 12,
    addedAt: NOW_MS - 30_000,
  },
];

const HISTORY: HistoryItem[] = [
  {
    id: "h1",
    md5: "n1",
    title: "Neuromancer",
    author: "William Gibson",
    format: "epub",
    dir: "~/Downloads/books",
    filePath: "~/Downloads/books/Neuromancer.epub",
    sizeBytes: 420_000,
    completedAt: NOW_MS - 3_600_000,
  },
  {
    id: "h2",
    md5: "n2",
    title: "Snow Crash",
    author: "Neal Stephenson",
    format: "pdf",
    dir: "~/Downloads/books",
    filePath: "~/Downloads/books/Snow Crash.pdf",
    sizeBytes: 2.1e6,
    completedAt: NOW_MS - 86_400_000,
  },
];

function fakeQueue(items: QueueItem[], history: HistoryItem[]): DownloadQueue {
  const stub = {
    getItems: () => items,
    getHistory: () => history,
    on: () => stub,
    off: () => stub,
  };
  return stub as unknown as DownloadQueue;
}

function makeStore(
  overrides: Partial<Store> = {},
  items: QueueItem[] = [],
  history: HistoryItem[] = [],
): Store {
  const noop = (): void => {};
  return {
    config: {
      downloadDir: "~/Downloads/books",
      annaBaseUrl: "annas-archive.pk",
      libgenBaseUrl: "libgen.li",
    } as Config,
    setConfig: noop,
    queue: fakeQueue(items, history),
    query: "dune frank herbert",
    setQuery: noop,
    submitQuery: noop,
    results: RESULTS,
    setResults: noop,
    appendResults: noop,
    searching: false,
    setSearching: noop,
    mirrors: [] as MirrorHealthItem[],
    selectedIndex: 0,
    setSelectedIndex: noop,
    editingQuery: false,
    section: "search",
    setSection: noop,
    downloadFocus: 0,
    setDownloadFocus: noop,
    notice: null,
    setNotice: noop,
    startDownload: noop,
    quitAll: noop,
    listRows: 10,
    contentWidth: CONTENT_WIDTH,
    tick: 0,
    ...overrides,
  };
}

function save(
  name: string,
  store: Store,
  node: React.ReactNode,
  extra: Partial<AnsiToSvgOptions> = {},
): void {
  const { lastFrame, unmount } = render(
    <StoreContext.Provider value={store}>{node}</StoreContext.Provider>,
  );
  const frame = lastFrame() ?? "";
  unmount();
  if (!/\x1b\[/.test(frame)) {
    throw new Error(`${name}: frame has no ANSI colors (FORCE_COLOR didn't take)`);
  }
  writeFileSync(
    join(OUT_DIR, `${name}.svg`),
    ansiToSvg(frame, { cols: COLS, title: "annlnk", ...extra }),
  );
  console.log(`preview/${name}.svg`);
}

save(
  "splash",
  makeStore({ query: "" }),
  <Box flexDirection="column" paddingX={1} height={24} width={COLS}>
    <Splash query="" width={COLS} height={26} />
  </Box>,
);

save(
  "search",
  makeStore({
    section: "search",
    query: "dune frank herbert",
    results: RESULTS,
    selectedIndex: 0,
    editingQuery: false,
    searching: false,
    listRows: 8,
    mirrors: [
      { source: "anna", host: "annas-archive.pk", state: "down", error: "DDoS-Guard challenge" },
      { source: "anna", host: "annas-archive.gd", state: "down", error: "DDoS-Guard challenge" },
      { source: "libgen", host: "libgen.li", state: "up" },
    ],
  }),
  <Box flexDirection="column" width={COLS} paddingX={1}>
    <Logo compact />
    <Rule width={RULE_WIDTH} />
    <Box flexDirection="row">
      <Sidebar />
      <Box flexDirection="column" width={CONTENT_WIDTH} marginLeft={1}>
        <SearchBox
          value="dune frank herbert"
          width={CONTENT_WIDTH}
          terminalCols={COLS}
          searching={false}
          focused={false}
        />
        <MirrorHealth
          mirrors={[
            { source: "anna", host: "annas-archive.pk", state: "down", error: "DDoS-Guard challenge" },
            { source: "libgen", host: "libgen.li", state: "up" },
          ]}
        />
        <Results />
      </Box>
    </Box>
    <Footer section="search" />
  </Box>,
);

save(
  "downloads",
  makeStore(
    { section: "downloads", downloadFocus: 0, listRows: 8 },
    DOWNLOADS,
    HISTORY,
  ),
  <Box flexDirection="column" width={COLS} paddingX={1}>
    <Logo compact />
    <Rule width={RULE_WIDTH} />
    <Box flexDirection="row">
      <Sidebar />
      <Box flexDirection="column" width={CONTENT_WIDTH} marginLeft={1}>
        <Downloads />
      </Box>
    </Box>
    <Footer section="downloads" />
  </Box>,
);
