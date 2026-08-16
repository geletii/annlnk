import { Box, Text } from "ink";
import { useMemo } from "react";
import { useStore } from "../store.js";
import { formatBytes, truncate } from "../../util/format.js";
import { listScrollOffset } from "../util/scroll.js";
import { downloadBadgeLabel, SPINNER_FRAMES, useSpinnerFrame } from "./ActivityBar.js";
import { SearchActivity } from "./SearchActivity.js";
import { COLOR, ICON } from "../theme.js";
import type { SourceId } from "../../sources/types.js";
import type { DownloadStatus } from "../../download/types.js";

function sourceBadges(sources: SourceId[]): string {
  const short: Record<SourceId, string> = {
    anna: "AA",
    libgen: "LG",
  };
  return sources.map((s) => short[s]).join("·");
}

export function Results() {
  const {
    results,
    selectedIndex,
    editingQuery,
    searching,
    mirrors,
    listRows,
    contentWidth,
    queue,
    tick,
  } = useStore();

  const downloadById = useMemo(() => {
    const map = new Map<string, DownloadStatus>();
    for (const it of queue.getItems()) map.set(it.id, it.status);
    return map;
  }, [queue, tick]);

  const showSpinner = useMemo(
    () => [...downloadById.values()].some((s) => s === "queued" || s === "resolving"),
    [downloadById],
  );
  const frame = useSpinnerFrame(showSpinner);

  if (searching && results.length === 0) {
    return <SearchActivity width={contentWidth} />;
  }

  if (!searching && results.length === 0) {
    const allDown =
      mirrors.length > 0 &&
      mirrors.filter((m) => m.host !== "*").every((m) => m.state === "down") &&
      mirrors.some((m) => m.host !== "*");
    return (
      <Text color={COLOR.muted}>
        {allDown ? "Sources are down. Try again in a bit." : "No results. Try another query."}
      </Text>
    );
  }

  const offset = listScrollOffset(selectedIndex, listRows, results.length);
  const visible = results.slice(offset, offset + listRows);

  return (
    <Box flexDirection="column">
      {offset > 0 && <Text color={COLOR.muted}>↑ {offset} more above</Text>}
      {visible.map((book, i) => {
        const index = offset + i;
        const selected = !editingQuery && index === selectedIndex;
        const prefix = selected ? "› " : "  ";
        const badge = `[${sourceBadges(book.sources)}]`;
        const meta = ` · ${book.format.toUpperCase()} ${formatBytes(book.sizeBytes)}`;
        const author = book.author && book.author !== "Unknown" ? book.author : "";
        const dlStatus = downloadById.get(book.id);
        const dlSuffix = dlStatus
          ? ` · ${dlStatus === "queued" || dlStatus === "resolving" ? SPINNER_FRAMES[frame] : ICON.dl} ${downloadBadgeLabel(dlStatus)}`
          : "";

        const fixed =
          prefix.length + badge.length + 1 + meta.length + dlSuffix.length + (author ? 3 : 0);
        const titleMax = Math.max(22, Math.floor((contentWidth - fixed) * 0.62));
        const authorMax = Math.max(12, contentWidth - fixed - titleMax - 1);
        const title = truncate(book.title, titleMax);
        const authorShown = author ? truncate(author, authorMax) : "";

        return (
          <Box key={`${book.id}-${index}`} flexDirection="column">
            <Text color={selected ? COLOR.highlight : COLOR.title}>
              {prefix}
              <Text color={COLOR.accent}>{badge}</Text> {title}
              {authorShown ? <Text color={COLOR.muted}> · {authorShown}</Text> : null}
              <Text color={COLOR.muted}>{meta}</Text>
              {dlStatus ? <Text color={COLOR.accent}>{dlSuffix}</Text> : null}
            </Text>
          </Box>
        );
      })}
      {offset + listRows < results.length && (
        <Text color={COLOR.muted}>↓ {results.length - offset - listRows} more below</Text>
      )}
      {searching && (
        <Text color={COLOR.muted}>
          {SPINNER_FRAMES[frame]} Still searching…
        </Text>
      )}
    </Box>
  );
}
