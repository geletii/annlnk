import { Box, Text } from "ink";
import { IndeterminateBar, SPINNER_FRAMES, useSpinnerFrame } from "./ActivityBar.js";
import { COLOR } from "../theme.js";

export function SearchActivity({ width }: { width: number }) {
  const frame = useSpinnerFrame(true);
  const barW = Math.min(32, Math.max(16, width - 8));

  return (
    <Box flexDirection="column" marginTop={1}>
      <Text color={COLOR.accent}>
        {SPINNER_FRAMES[frame]} Searching…
      </Text>
      <IndeterminateBar frame={frame} width={barW} />
    </Box>
  );
}
