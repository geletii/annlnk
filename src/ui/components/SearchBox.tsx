import { Box, Text } from "ink";
import { SPINNER_FRAMES, useSpinnerFrame } from "./ActivityBar.js";
import { COLOR } from "../theme.js";

const MIN_WIDTH = 28;

/** Clamp search box width so borders fit inside the terminal. */
export function searchBoxWidth(preferred: number, terminalCols: number): number {
  const maxW = Math.max(MIN_WIDTH, terminalCols - 4);
  return Math.max(MIN_WIDTH, Math.min(preferred, maxW));
}

export function searchBoxBorderLines(boxW: number, label: string): { top: string; bottom: string } {
  const dashes = Math.max(0, boxW - 2 - label.length);
  const top = "┌" + label + "─".repeat(dashes) + "┐";
  const bottom = "└" + "─".repeat(boxW - 2) + "┘";
  return { top, bottom };
}

export function SearchBox({
  value,
  width,
  terminalCols,
  placeholder = "Search for a book…",
  searching = false,
  focused = false,
}: {
  value: string;
  width: number;
  terminalCols?: number;
  placeholder?: string;
  searching?: boolean;
  focused?: boolean;
}) {
  const boxW = searchBoxWidth(width, terminalCols ?? width);
  const frame = useSpinnerFrame(searching);
  const label = searching ? ` Search ${SPINNER_FRAMES[frame]} ` : " Search ";
  const { top, bottom } = searchBoxBorderLines(boxW, label);

  const prompt = "> ";
  const cursor = focused ? "▌" : "";
  const innerW = boxW - 4;
  const maxText = Math.max(0, innerW - prompt.length - cursor.length);
  const raw = value || placeholder;
  const shown = raw.length > maxText ? raw.slice(0, maxText) : raw;

  return (
    <Box flexDirection="column" width={boxW} flexShrink={0} height={3}>
      <Text color={COLOR.border}>{top}</Text>
      <Box width={boxW} flexDirection="row" flexShrink={0} height={1}>
        <Text color={COLOR.border}>│ </Text>
        <Box flexGrow={1} minWidth={0} flexDirection="row">
          <Text color={COLOR.accent}>{prompt}</Text>
          <Text color={value ? COLOR.title : COLOR.muted} wrap="truncate-end">
            {shown}
          </Text>
          {value ? <Text color={COLOR.accent}>{cursor}</Text> : null}
        </Box>
        <Text color={COLOR.border}> │</Text>
      </Box>
      <Text color={COLOR.border}>{bottom}</Text>
    </Box>
  );
}
