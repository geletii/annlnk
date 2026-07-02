# Contributing to annlnk

annlnk stays small on purpose. The best way in is to read the code you're about to touch, match how it already works, and keep your change tight.

This project is [inspired by baairon's torlink](https://github.com/baairon/torlink). When in doubt about structure or tone, look at how torlink handles the same concern — then adapt it for books, not torrents.

## Set up

```sh
git clone https://github.com/geletii/annlnk
cd annlnk
npm install
npm run dev
```

`npm run dev` runs the live TUI through tsx, no build step. The README's [Contributing](README.md#contributing) section has the build variant if you want it.

## Before you open a PR

Run these and make sure they're clean:

```sh
npm run typecheck   # tsc --noEmit, zero errors
npm test            # vitest, all green
```

Then check your change against the standards below. The pull request template walks you through the same list.

## The standards

### Match the existing grain

Reuse what's there before you write something new. Key hints live in `footerHints` and `HELP_LINES` (`src/ui/keymap.ts`). Shared app state is the `Store` interface (`src/ui/store.ts`). Source adapters live under `src/sources/`.

If you catch yourself adding a parallel way to do something the codebase already does, stop and use the one that's already there.

### Stay additive, never break muscle memory

People already have the current keys in their fingers. New behavior should layer on, not overwrite. If your change retrains an existing key, it needs a real reason and a clear note in the PR.

### Cross-platform or it doesn't ship

annlnk runs on Windows, macOS, and Linux, so anything that touches the OS branches all three. Download paths use `env-paths` and platform-aware defaults in `src/config/paths.ts`. "Works on my machine" is not the bar.

### Fail soft, never crash

When something the user can't control goes wrong, degrade gracefully and say so. Reach for a clear message and a fallback before you reach for an exception.

### Test the logic

Non-trivial logic gets a vitest test. Pure functions are easy — see `src/util/format.test.ts`. Source parsers should get fixture tests when HTML changes — see `src/sources/anna.test.ts` and `src/sources/libgen.test.ts`. Run the suite with `npm test`.

### Wire the UI surface, and keep it minimal

annlnk shows one contextual footer plus a `?` cheatsheet, never a wall of commands. When you add a key, update both `HELP_LINES` and `footerHints` in `src/ui/keymap.ts`.

If you add a `Store` field, update `makeStore` in `scripts/render-previews-impl.tsx` too, or `npm run previews` breaks.

### Respect the calm theme

annlnk is cyan and magenta and quiet. There is exactly one gradient, the wordmark sheen. Everything else is solid color. Please don't add a second gradient.

## Source adapters

When Anna's Archive or LibGen change their HTML, update the relevant file under `src/sources/` and add a fixture test if possible.

## Commits and pull requests

- Use [Conventional Commits](https://www.conventionalcommits.org) prefixes: `feat:`, `fix:`, `docs:`, `chore:`, `refactor:`.
- Say why, not just what. The diff already shows the what.
- One concern per pull request. Two unrelated ideas are two PRs.

Thanks for helping keep annlnk sharp.
