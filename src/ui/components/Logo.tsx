import { Box, Text } from "ink";
import { COLOR } from "../theme.js";

export const BLOCK_LOGO_LINES = [
  " █████╗ ███╗   ██╗███╗   ██╗██╗     ███╗   ██╗██╗  ██╗",
  "██╔══██╗████╗  ██║████╗  ██║██║     ████╗  ██║██║ ██╔╝",
  "███████║██╔██╗ ██║██╔██╗ ██║██║     ██╔██╗ ██║█████╔╝ ",
  "██╔══██║██║╚██╗██║██║╚██╗██║██║     ██║╚██╗██║██╔═██╗ ",
  "██║  ██║██║ ╚████║██║ ╚████║███████╗██║ ╚████║██║  ██╗",
  "╚═╝  ╚═╝╚═╝  ╚═══╝╚═╝  ╚═══╝╚══════╝╚═╝  ╚═══╝╚═╝  ╚═╝",
];

export function Logo({ centered = false, compact = false }: { centered?: boolean; compact?: boolean }) {
  if (compact) {
    return (
      <Text bold color={COLOR.brand}>
        annlnk
        <Text color={COLOR.muted}> · books in your terminal</Text>
      </Text>
    );
  }
  return (
    <Box flexDirection="column" alignItems={centered ? "center" : "flex-start"}>
      {/* Keep the art rows in one left-aligned block so they stay aligned,
          then center the whole block (not each row) via the parent. */}
      <Box flexDirection="column" alignItems="flex-start">
        {BLOCK_LOGO_LINES.map((line, i) => (
          <Text key={i} color={COLOR.accent}>
            {line}
          </Text>
        ))}
      </Box>
      <Text color={COLOR.muted}>Books in your terminal · npx annlnk</Text>
    </Box>
  );
}
