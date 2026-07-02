export const HELP_TEXT = `annlnk — book finder and downloader in your terminal

Usage:
  annlnk [options]

Options:
  -h, --help       Show this help
  -v, --version    Show version
  --format <ext>   Prefer format: pdf, epub, mobi
  --lang <code>    Language filter (e.g. english)

Environment:
  ANNAS_SECRET_KEY   Optional Anna's Archive API key for fast downloads
  ANNAS_BASE_URL     Anna's Archive mirror (default: annas-archive.pk)
  ANNLNK_DOWNLOAD_DIR  Download folder override

Run without arguments to open the interactive UI.
`;

export type CliCommand =
  | { kind: "run"; format?: string; lang?: string }
  | { kind: "help" }
  | { kind: "version" }
  | { kind: "invalid"; arg: string };

export function parseCliArgs(argv: string[]): CliCommand {
  let format: string | undefined;
  let lang: string | undefined;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") return { kind: "help" };
    if (arg === "-v" || arg === "--version") return { kind: "version" };
    if (arg === "--format") {
      format = argv[++i];
      if (!format) return { kind: "invalid", arg: "--format" };
      continue;
    }
    if (arg === "--lang") {
      lang = argv[++i];
      if (!lang) return { kind: "invalid", arg: "--lang" };
      continue;
    }
    if (arg.startsWith("-")) return { kind: "invalid", arg };
  }

  return { kind: "run", format, lang };
}
