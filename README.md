<p align="center">
  <img src="preview/splash.svg?v=2" alt="annlnk — books straight from your terminal" style="max-width: 832px; width: 100%; height: auto;">
</p>

Finding a book these days is a scavenger hunt. Anna's Archive moves mirrors every few weeks. LibGen throws up captchas. Half the download buttons are dead links dressed as PDFs.

**annlnk** is a book finder that lives in your terminal, with zero setup and nothing to configure. One search checks Anna's Archive and LibGen at once, and whatever you pick downloads straight to your computer. The files are yours, saved to your downloads folder.

> Mostly copied [baairon's torlink](https://github.com/baairon/torlink) — the same terminal-first idea, applied to books.

## Get started

1. **Install Node** (from [nodejs.org](https://nodejs.org)), it's all annlnk needs — Node 22+.
2. **Open your terminal.**
3. **Start it:**

   ```sh
   npx annlnk
   ```

That's the only thing you'll type. annlnk opens straight to a search bar: type what you want, press Enter, and results stream in. From there it's all keypresses, nothing to memorize, and `?` brings up the full list anytime.

## Finding something

Type what you're looking for and press Enter. Results stream in from every source as they answer, tagged with `[AA]` for Anna's Archive or `[LG]` for LibGen. Arrow to what you want and press Enter to download.

<p align="center">
  <img src="preview/search.svg?v=2" alt="annlnk search view: merged results from Anna's Archive and LibGen" style="max-width: 832px; width: 100%; height: auto;">
</p>

| Key | Action |
| --- | --- |
| `↑/↓` | Navigate results |
| `↵` | Search / download selected |
| `Tab` | Switch Search / Downloads |
| `?` | Help |
| `^c` | Quit |

## Your downloads

Active downloads sit up top with their progress, speed, and time left; when one finishes it drops into Recently downloaded just below, so the list stays tidy. Downloads run in the background while you keep searching, so you can queue up as many as you want.

<p align="center">
  <img src="preview/downloads.svg?v=2" alt="annlnk downloads view: active progress and recently finished books" style="max-width: 832px; width: 100%; height: auto;">
</p>

Files save to `~/Downloads/books` on Mac/Linux and `%USERPROFILE%\Downloads\books` on Windows. Config and cache live in the OS app-data folder via `env-paths`.

Downloads use a fallback chain — no API key required for most books:

1. **LibGen direct** (default, fast)
2. **Anna's Archive fast API** (optional, if you set `ANNAS_SECRET_KEY`)

## What it searches

| Source | Notes |
| --- | --- |
| Anna's Archive | Full metadata search across mirrors |
| LibGen | Direct mirror search and download |

If a source is down, the search carries on without it. In some regions (e.g. Singapore) LibGen mirrors may return HTTP 503 — use a VPN if downloads fail while search still works.

Mirror addresses are refreshed at startup from the repository registry and
[SLUM](https://open-slum.org/), then cached locally for six hours. This lets
installed copies pick up domain changes without waiting for a new npm release.

## Optional: fast downloads

Set your Anna's Archive secret key for faster downloads:

```sh
export ANNAS_SECRET_KEY=your_key_here
npx annlnk
```

## Environment variables

| Variable | Description |
| --- | --- |
| `ANNLNK_DOWNLOAD_DIR` | Override download folder (default: `~/Downloads/books`) |
| `ANNAS_SECRET_KEY` | Anna's Archive API key for fast downloads |
| `ANNAS_BASE_URL` | Anna's Archive mirror (default: `annas-archive.pk`) |
| `ANNAS_COOKIE` | Browser `Cookie` header for AA (passes DDoS-Guard after you open the site once) |
| `LIBGEN_COOKIE` | Browser `Cookie` header for LibGen when a mirror enables Cloudflare |
| `FLARESOLVERR_URL` | Optional local FlareSolverr, e.g. `http://127.0.0.1:8191` |
| `ANNLNK_MIRROR_REGISTRY_URL` | Optional URL for a self-hosted mirror registry |

## CLI flags

```sh
npx annlnk --format epub --lang english
```

## Contributing

To run or work on annlnk locally:

1. Clone the repository and open the folder.
2. Install dependencies:
   ```sh
   npm install
   ```
3. Run the development version:
   ```sh
   npm run dev
   ```
   Or build it and run the bundled version:
   ```sh
   npm run build
   npx annlnk
   ```

Before opening a PR, skim [CONTRIBUTING.md](CONTRIBUTING.md); it lays out the bar for changes.

After UI changes, regenerate README screenshots:

```sh
npm run previews
```

## Privacy

Your files stay on your disk. Search queries and download URLs go directly to
Anna's Archive and LibGen. At startup, annlnk fetches mirror hostnames (not
queries or file data) from GitHub and SLUM.

## Disclaimer

This tool is for educational and personal use. Respect copyright laws in your jurisdiction. The authors are not responsible for misuse.

## License

MIT

<!--## Star History

<a href="https://www.star-history.com/?repos=geletii%2Fannlnk&type=date&legend=top-left">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=geletii/annlnk&type=date&theme=dark&legend=top-left" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/chart?repos=geletii/annlnk&type=date&legend=top-left" />
   <img alt="Star History Chart" src="https://api.star-history.com/chart?repos=geletii/annlnk&type=date&legend=top-left" />
 </picture>
</a>-->
