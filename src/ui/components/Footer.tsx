import { Text } from "ink";
import { COLOR } from "../theme.js";
import { footerHints, type Section } from "../keymap.js";

export function Footer({ section }: { section: Section }) {
  return <Text color={COLOR.muted}>{footerHints(section)}</Text>;
}
