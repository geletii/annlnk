import { useEffect, useState } from "react";
import { Text } from "ink";
import { COLOR } from "../theme.js";
import type { DownloadStatus } from "../../download/types.js";

export const SPINNER_FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];

export function useSpinnerFrame(active: boolean): number {
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setFrame((f) => (f + 1) % SPINNER_FRAMES.length), 100);
    return () => clearInterval(t);
  }, [active]);
  return frame;
}

export function statusLabel(status: DownloadStatus): string {
  switch (status) {
    case "queued":
      return "starting…";
    case "resolving":
      return "finding link…";
    case "downloading":
      return "downloading";
    case "paused":
      return "paused";
    case "failed":
      return "failed";
    default:
      return status;
  }
}

export function IndeterminateBar({ frame, width = 20 }: { frame: number; width?: number }) {
  const cells = Array.from({ length: width }, () => "░");
  const head = frame % (width + 6);
  for (let i = 0; i < 5; i++) {
    const at = head - i;
    if (at >= 0 && at < width) cells[at] = "█";
  }
  return <Text color={COLOR.accent}>[{cells.join("")}]</Text>;
}

export function downloadBadgeLabel(status: DownloadStatus): string {
  switch (status) {
    case "queued":
      return "queued";
    case "resolving":
      return "resolving…";
    case "downloading":
      return "downloading…";
    case "paused":
      return "paused";
    default:
      return status;
  }
}
