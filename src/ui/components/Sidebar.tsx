import { Box, Text } from "ink";
import { useStore } from "../store.js";
import { COLOR } from "../theme.js";
import type { Section } from "../keymap.js";

const TABS: { id: Section; label: string }[] = [
  { id: "search", label: "Search" },
  { id: "downloads", label: "Downloads" },
];

export function Sidebar() {
  const { section, setSection, queue } = useStore();
  const active = queue.getItems().filter((i) =>
    ["queued", "resolving", "downloading"].includes(i.status),
  ).length;

  return (
    <Box flexDirection="column" width={14}>
      {TABS.map((tab) => {
        const selected = section === tab.id;
        const badge = tab.id === "downloads" && active > 0 ? ` (${active})` : "";
        return (
          <Text key={tab.id} color={selected ? COLOR.accent : COLOR.muted}>
            {selected ? "▸ " : "  "}
            {tab.label}
            {badge}
          </Text>
        );
      })}
    </Box>
  );
}

export const RAIL_WIDTH = 14;
