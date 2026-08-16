import { Text } from "ink";
import { COLOR, ICON } from "../theme.js";
import { groupMirrorHealth } from "../../sources/health.js";
import type { MirrorHealth as MirrorHealthItem } from "../../sources/types.js";

function markColor(state: "checking" | "up" | "down" | "mixed"): string {
  if (state === "up") return COLOR.success;
  if (state === "down") return COLOR.error;
  if (state === "mixed") return COLOR.warn;
  return COLOR.accent;
}

function mark(state: "checking" | "up" | "down" | "mixed"): string {
  if (state === "up") return ICON.done;
  if (state === "down") return ICON.fail;
  if (state === "mixed") return "";
  return "…";
}

export function MirrorHealth({
  mirrors,
}: {
  mirrors: MirrorHealthItem[];
  width?: number;
}) {
  const groups = groupMirrorHealth(mirrors);
  if (!groups.length) return null;

  return (
    <Text wrap="truncate-end">
      {groups.map((g, i) => (
        <Text key={g.id}>
          {i > 0 ? <Text color={COLOR.muted}>  ·  </Text> : null}
          <Text color={COLOR.muted}>{g.label} </Text>
          {g.state === "mixed" ? null : (
            <Text color={markColor(g.state)}>{mark(g.state)}</Text>
          )}
          {g.detail ? (
            <Text color={COLOR.muted}>
              {g.state === "mixed" ? g.detail : ` ${g.detail}`}
            </Text>
          ) : null}
        </Text>
      ))}
    </Text>
  );
}
