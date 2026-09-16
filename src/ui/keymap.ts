export type Section = "search" | "downloads";

export function footerHints(section: Section): string {
  if (section === "downloads") {
    return "↑↓ move · Tab search · ^c quit · ? help";
  }
  return "type to search · ↑↓ move · ↵ download · Tab downloads · ^c quit · ? help";
}

export const HELP_LINES = [
  "annlnk — book finder in your terminal",
  "",
  "Search",
  "  Type a query and press Enter",
  "  Results stream from Anna's Archive and LibGen",
  "  AA / LG ✓✗ under search shows which mirrors answered",
  "",
  "Keys",
  "  ↑/↓     Navigate results or downloads",
  "  ↵       Search, or download selected book",
  "  Tab     Switch Search / Downloads",
  "  ?       Toggle this help",
  "  ^c      Quit",
  "",
  "Optional: set ANNAS_SECRET_KEY for fast Anna's Archive downloads",
  "Optional: set ANNAS_COOKIE if AA search hits DDoS-Guard",
];
