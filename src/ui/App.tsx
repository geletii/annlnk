import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Box, Text, useApp, useInput, useStdout } from "ink";
import { promises as fs } from "node:fs";
import { loadConfig, saveConfig, type Config } from "../config/config.js";
import { bootstrapMirrorRegistry } from "../mirrors/slum.js";
import { DownloadQueue } from "../download/queue.js";
import { loadQueue } from "../download/persist.js";
import { reconcileQueue } from "../download/reconcile.js";
import { truncate, cleanText } from "../util/format.js";
import { StoreContext, type Store } from "./store.js";
import { Logo } from "./components/Logo.js";
import { SearchBox } from "./components/SearchBox.js";
import { Sidebar, RAIL_WIDTH } from "./components/Sidebar.js";
import { Rule } from "./components/Rule.js";
import { Footer } from "./components/Footer.js";
import { HelpOverlay } from "./components/HelpOverlay.js";
import { Results } from "./components/Results.js";
import { MirrorHealth } from "./components/MirrorHealth.js";
import { Downloads } from "./components/Downloads.js";
import { Splash } from "./views/Splash.js";
import { useConcurrentSearch } from "./hooks/useConcurrentSearch.js";
import { SPINNER_FRAMES, useSpinnerFrame } from "./components/ActivityBar.js";
import { ICON, COLOR } from "./theme.js";
import type { BookResult } from "../sources/types.js";
import type { Section } from "./keymap.js";

type View = "splash" | "main";

const DEFAULT_CONFIG: Config = {
  downloadDir: "",
  annaBaseUrl: "annas-archive.pk",
  libgenBaseUrl: "libgen.li",
};

export function App({
  preferredFormat,
  preferredLang,
  onQuit,
}: {
  preferredFormat?: string;
  preferredLang?: string;
  onQuit?: () => void;
} = {}) {
  const { exit } = useApp();
  const { stdout } = useStdout();

  const [size, setSize] = useState({
    rows: stdout?.rows ?? 24,
    cols: stdout?.columns ?? 80,
  });

  useEffect(() => {
    if (!stdout) return;
    const onResize = () =>
      setSize({ rows: stdout.rows ?? 24, cols: stdout.columns ?? 80 });
    stdout.on("resize", onResize);
    return () => {
      stdout.off("resize", onResize);
    };
  }, [stdout]);

  const [queue, setQueue] = useState<DownloadQueue | null>(null);
  const [config, setConfigState] = useState<Config | null>(null);
  const [view, setView] = useState<View>("splash");
  const [query, setQuery] = useState("");
  const [section, setSection] = useState<Section>("search");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [editingQuery, setEditingQuery] = useState(false);
  const [downloadFocus, setDownloadFocus] = useState(0);
  const [showHelp, setShowHelp] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [bootStatus, setBootStatus] = useState("Loading annlnk…");
  const [tick, setTick] = useState(0);
  const booting = useRef(false);

  const { search, searching, results, mirrors, reset: resetSearch } =
    useConcurrentSearch(config ?? DEFAULT_CONFIG, preferredFormat, preferredLang);

  const bootFrame = useSpinnerFrame(!config || !queue);

  useEffect(() => {
    if (booting.current) return;
    booting.current = true;
    void (async () => {
      const cfg = await loadConfig();
      if (preferredFormat) cfg.preferredFormat = preferredFormat;
      if (preferredLang) cfg.preferredLang = preferredLang;

      setBootStatus("Discovering mirrors…");
      const mirrors = await bootstrapMirrorRegistry(
        cfg.annaBaseUrl,
        cfg.libgenBaseUrl,
      );
      cfg.annaMirrors = mirrors.anna;
      cfg.libgenMirrors = mirrors.libgen;

      const q = new DownloadQueue(cfg);
      await q.restoreHistory();
      q.restore(reconcileQueue(await loadQueue()));
      setConfigState(cfg);
      setQueue(q);
    })();
  }, [preferredFormat, preferredLang]);

  useEffect(() => {
    if (!queue) return;
    const onUpdate = () => setTick((t) => t + 1);
    const onCompleted = (name: string) =>
      setNotice(`${ICON.done} ${truncate(cleanText(name), 40)}`);
    queue.on("update", onUpdate);
    queue.on("completed", onCompleted);
    return () => {
      queue.off("update", onUpdate);
      queue.off("completed", onCompleted);
    };
  }, [queue]);

  useEffect(() => () => queue?.suspend(), [queue]);

  const quitAll = useCallback(() => {
    queue?.persistSync();
    if (onQuit) onQuit();
    else exit();
  }, [queue, onQuit, exit]);

  const setConfig = useCallback(
    (c: Config) => {
      setConfigState(c);
      queue?.setConfig(c);
      void saveConfig(c);
    },
    [queue],
  );

  const startDownload = useCallback(
    (book: BookResult) => {
      if (!config || !queue) return;
      void fs.mkdir(config.downloadDir, { recursive: true }).catch(() => {});
      queue.add(book, config.downloadDir);
      setDownloadFocus(0);
      setNotice(`${ICON.dl} ${truncate(cleanText(book.title), 40)}`);
    },
    [config, queue],
  );

  const submitQuery = useCallback(
    (raw: string) => {
      const q = raw.trim();
      setQuery(q);
      setView("main");
      setSection("search");
      setSelectedIndex(0);
      setEditingQuery(false);
      if (q) search(q);
      else resetSearch();
    },
    [search, resetSearch],
  );

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(t);
  }, [notice]);

  const rows = size.rows;
  const cols = size.cols;
  const showFooter = rows >= 12;
  const noticeRows = notice ? 1 : 0;
  const footerRows = showFooter ? 1 : 0;
  // The outer container is (rows - 1) tall (see height={rows - 1} below).
  // Fixed chrome above the body: logo (1) + optional notice + rule (1).
  const bodyH = Math.max(6, rows - 1 - 2 - noticeRows - footerRows);
  // Inside the body the search view stacks: the 3-line search box, the 1-line
  // hint, and the results list (plus a scroll-indicator line). The box itself
  // has a fixed height and never shrinks, so the input is always visible.
  const healthRows = section === "search" && mirrors.length ? 1 : 0;
  const listRows = Math.max(4, bodyH - 3 - 1 - 1 - healthRows);
  const contentWidth = Math.max(40, cols - RAIL_WIDTH - 2);
  const ruleWidth = Math.max(10, cols - 2);
  void tick;

  const store: Store | null = useMemo(() => {
    if (!queue || !config) return null;
    return {
      config,
      setConfig,
      queue,
      query,
      setQuery,
      submitQuery,
      results,
      setResults: () => {},
      appendResults: () => {},
      searching,
      setSearching: () => {},
      mirrors,
      selectedIndex,
      setSelectedIndex,
      editingQuery,
      section,
      setSection,
      downloadFocus,
      setDownloadFocus,
      notice,
      setNotice,
      startDownload,
      quitAll,
      listRows,
      contentWidth,
      preferredFormat,
      preferredLang,
      tick,
    };
  }, [
    queue,
    config,
    query,
    submitQuery,
    results,
    searching,
    mirrors,
    selectedIndex,
    editingQuery,
    section,
    downloadFocus,
    notice,
    startDownload,
    quitAll,
    listRows,
    contentWidth,
    preferredFormat,
    preferredLang,
    tick,
    setConfig,
  ]);

  useInput(
    (input, key) => {
      if (key.ctrl && input === "c") {
        quitAll();
        return;
      }

      if (showHelp) {
        if (input === "?" || key.escape) setShowHelp(false);
        return;
      }

      if (input === "?") {
        setShowHelp(true);
        return;
      }

      if (view === "splash") {
        if (key.return) {
          submitQuery(query);
          return;
        }
        if (key.backspace || key.delete) {
          setQuery((q) => q.slice(0, -1));
          return;
        }
        if (input && input.length === 1 && !key.ctrl && !key.meta) {
          setQuery((q) => q + input);
        }
        return;
      }

      if (key.tab) {
        setEditingQuery(false);
        setSection(section === "search" ? "downloads" : "search");
        return;
      }

      if (key.escape) {
        setEditingQuery(false);
        setView("splash");
        resetSearch();
        return;
      }

      if (section === "search") {
        if (editingQuery) {
          if (key.downArrow) {
            setEditingQuery(false);
            return;
          }
          if (key.return) {
            submitQuery(query);
            return;
          }
          if (key.backspace || key.delete) {
            setQuery((q) => q.slice(0, -1));
            return;
          }
          if (input && input.length === 1 && !key.ctrl && !key.meta) {
            setQuery((q) => q + input);
          }
          return;
        }

        if (key.upArrow) {
          setSelectedIndex(Math.max(0, selectedIndex - 1));
          return;
        }
        if (key.downArrow) {
          setSelectedIndex(Math.min(Math.max(0, results.length - 1), selectedIndex + 1));
          return;
        }
        if (key.return) {
          if (!results.length) submitQuery(query);
          else if (results[selectedIndex]) startDownload(results[selectedIndex]);
          return;
        }
        if (key.backspace || key.delete) {
          setEditingQuery(true);
          setQuery((q) => q.slice(0, -1));
          return;
        }
        if (input && input.length === 1 && !key.ctrl && !key.meta) {
          setEditingQuery(true);
          setQuery((q) => q + input);
        }
        return;
      }

      if (section === "downloads") {
        const items = queue?.getItems() ?? [];
        if (key.upArrow) setDownloadFocus(Math.max(0, downloadFocus - 1));
        if (key.downArrow)
          setDownloadFocus(Math.min(Math.max(0, items.length - 1), downloadFocus + 1));
      }
    },
    { isActive: !!store },
  );

  if (!store) {
    return (
      <Box padding={1}>
        <Text color={COLOR.muted}>
          {SPINNER_FRAMES[bootFrame]} {bootStatus}
        </Text>
      </Box>
    );
  }

  if (view === "splash") {
    return (
      <StoreContext.Provider value={store}>
        <Box flexDirection="column" paddingX={1} height={rows - 1}>
          <Splash query={query} width={cols} height={rows} />
        </Box>
      </StoreContext.Provider>
    );
  }

  return (
    <StoreContext.Provider value={store}>
      <Box flexDirection="column" paddingX={1} height={rows - 1}>
        <Logo compact />
        {notice ? <Text color={COLOR.success}>{notice}</Text> : null}
        <Rule width={ruleWidth} />
        {showHelp ? <HelpOverlay width={contentWidth} /> : null}

        <Box flexGrow={1}>
          <Sidebar />
          <Box flexDirection="column" width={contentWidth} marginLeft={1}>
            {section === "search" ? (
              <>
                <Box flexDirection="column" flexShrink={0}>
                  <SearchBox
                    value={query}
                    width={contentWidth}
                    terminalCols={cols}
                    searching={searching}
                    focused={editingQuery}
                  />
                  <Text color={COLOR.muted} wrap="truncate-end">
                    Some links fail — grab a few variants, then{" "}
                    <Text color={COLOR.accent}>Tab</Text> to Downloads.
                  </Text>
                  {mirrors.length ? (
                    <MirrorHealth mirrors={mirrors} width={contentWidth} />
                  ) : null}
                </Box>
                <Results />
              </>
            ) : (
              <Downloads />
            )}
          </Box>
        </Box>

        {showFooter ? <Footer section={section} /> : null}
      </Box>
    </StoreContext.Provider>
  );
}
