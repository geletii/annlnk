import { Box, Text } from "ink";
import { COLOR } from "../theme.js";

export function Rule({ width }: { width: number }) {
  return <Text color={COLOR.muted}>{"─".repeat(Math.max(1, width))}</Text>;
}
