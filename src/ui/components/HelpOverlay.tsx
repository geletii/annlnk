import { Box, Text } from "ink";
import { HELP_LINES } from "../keymap.js";
import { COLOR } from "../theme.js";

export function HelpOverlay({ width }: { width: number }) {
  return (
    <Box flexDirection="column" borderStyle="round" borderColor={COLOR.accent} paddingX={1}>
      {HELP_LINES.map((line, i) => (
        <Text key={i} color={line ? COLOR.title : COLOR.muted}>
          {line || " "}
        </Text>
      ))}
    </Box>
  );
}
