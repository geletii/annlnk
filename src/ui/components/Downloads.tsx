import { useMemo } from "react";
import { Box, Text } from "ink";
import { useStore } from "../store.js";
import { formatBytes, formatEta, formatSpeed, truncate } from "../../util/format.js";
import {
  IndeterminateBar,
  SPINNER_FRAMES,
  statusLabel,
  useSpinnerFrame,
} from "./ActivityBar.js";
import { COLOR, ICON } from "../theme.js";
import type { DownloadStatus } from "../../download/types.js";

function ProgressBar({ pct, width }: { pct: number; width: number }) {
  const filled = Math.round((pct / 100) * width);
  return (
    <Text color={COLOR.accent}>
      [{"█".repeat(filled)}
      <Text color={COLOR.muted}>{"░".repeat(Math.max(0, width - filled))}</Text>]
    </Text>
  );
}

function isPending(status: DownloadStatus): boolean {
  return status === "queued" || status === "resolving";
}

export function Downloads() {
  const { queue, downloadFocus, listRows, tick } = useStore();
  const items = queue.getItems();
  const history = queue.getHistory().slice(0, 5);
  const animating = useMemo(
    () => items.some((it) => isPending(it.status)),
    [items, tick],
  );
  const frame = useSpinnerFrame(animating);

  if (items.length === 0 && history.length === 0) {
    return <Text color={COLOR.muted}>No downloads yet. Press d on a search result.</Text>;
  }

  return (
    <Box flexDirection="column">
      {items.slice(0, listRows).map((it, i) => {
        const focused = i === downloadFocus;
        const pending = isPending(it.status);
        const statusColor =
          it.status === "failed"
            ? COLOR.error
            : it.status === "completed"
              ? COLOR.success
              : pending
                ? COLOR.accent
                : COLOR.title;
        return (
          <Box key={it.id} flexDirection="column" marginBottom={1}>
            <Text color={focused ? COLOR.highlight : statusColor}>
              {focused ? "› " : "  "}
              {pending ? (
                <Text color={COLOR.accent}>{SPINNER_FRAMES[frame]} </Text>
              ) : null}
              {truncate(`${it.author} - ${it.title}`, 42)}{" "}
              <Text color={COLOR.muted}>[{statusLabel(it.status)}]</Text>
            </Text>
            {pending && (
              <Box>
                <IndeterminateBar frame={frame} width={20} />
                <Text color={COLOR.muted}>
                  {" "}
                  {it.status === "queued" ? "Preparing download…" : "Resolving mirror…"}
                </Text>
              </Box>
            )}
            {it.status === "downloading" && (
              <Box>
                <ProgressBar pct={it.progress} width={20} />
                <Text color={COLOR.muted}>
                  {" "}
                  {it.progress}% {formatSpeed(it.speed)} ETA {formatEta(it.eta)}
                </Text>
              </Box>
            )}
            {it.status === "failed" && it.error && (
              <Text color={COLOR.error}>{"    "}{truncate(it.error, 60)}</Text>
            )}
          </Box>
        );
      })}

      {history.length > 0 && (
        <>
          <Text color={COLOR.muted}>Recently downloaded</Text>
          {history.map((h) => (
            <Text key={h.id} color={COLOR.success}>
              {ICON.done} {truncate(h.title, 50)}{" "}
              <Text color={COLOR.muted}>{formatBytes(h.sizeBytes)}</Text>
            </Text>
          ))}
        </>
      )}
    </Box>
  );
}
