import { Box, Text } from "ink";
import { Logo } from "../components/Logo.js";
import { SearchBox, searchBoxWidth } from "../components/SearchBox.js";
import { COLOR } from "../theme.js";

export function Splash({
  query,
  width,
  height,
}: {
  query: string;
  width: number;
  height: number;
}) {
  const boxW = searchBoxWidth(Math.min(56, Math.max(28, width - 6)), width);

  return (
    <Box
      flexDirection="column"
      height={Math.max(16, height - 4)}
      justifyContent="center"
      alignItems="center"
    >
      <Logo centered />
      <Text color={COLOR.muted}>anna&apos;s archive · libgen</Text>

      <Box marginY={1}>
        <SearchBox value={query} width={boxW} terminalCols={width} placeholder="Search for a book…" />
      </Box>

      <Text color={COLOR.muted}>↵ search · empty ↵ browse · ^c quit</Text>

      <Box marginTop={1}>
        <Text color={COLOR.vpnHint} dimColor>
          don&apos;t forget your vpn
        </Text>
      </Box>
    </Box>
  );
}
