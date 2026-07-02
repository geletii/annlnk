import { useEffect, useState } from "react";
import { Box, Text } from "ink";
import { IndeterminateBar, SPINNER_FRAMES, useSpinnerFrame } from "./ActivityBar.js";
import { COLOR } from "../theme.js";

const SEARCH_STAGES = [
  "Anna's Archive",
  "LibGen",
  "ranking results",
];

export function SearchActivity({ width }: { width: number }) {
  const frame = useSpinnerFrame(true);
  const [stage, setStage] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setStage((s) => (s + 1) % SEARCH_STAGES.length), 1600);
    return () => clearInterval(t);
  }, []);

  const barW = Math.min(32, Math.max(16, width - 8));

  return (
    <Box flexDirection="column" marginTop={1}>
      <Text color={COLOR.accent}>
        {SPINNER_FRAMES[frame]} Searching {SEARCH_STAGES[stage]}…
      </Text>
      <IndeterminateBar frame={frame} width={barW} />
    </Box>
  );
}
