import { Box, Text } from "ink";
import { COLOR } from "../theme.js";

export const BLOCK_LOGO = `
   █████╗ ███╗   ██╗███╗   ██╗██╗     ███╗   ██╗██╗  ██╗
  ██╔══██╗████╗  ██║████╗  ██║██║     ████╗  ██║██║ ██╔╝
  ███████║██╔██╗ ██║██╔██╗ ██║██║     ██╔██╗ ██║█████╔╝
  ██╔══██║██║╚██╗██║██║╚██╗██║██║     ██║╚██╗██║██╔═██╗
  ██║  ██║██║ ╚████║██║ ╚████║███████╗██║ ╚████║██║  ██╗
  ╚═╝  ╚═╝╚═╝  ╚═══╝╚═╝  ╚═══╝╚══════╝╚═╝  ╚═══╝╚═╝  ╚═╝`;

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
      <Text color={COLOR.accent}>{BLOCK_LOGO}</Text>
      <Text color={COLOR.muted}>Books in your terminal · npx annlnk</Text>
    </Box>
  );
}
