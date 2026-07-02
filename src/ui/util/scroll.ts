/** Keep `selected` visible inside a viewport of `viewport` rows. */
export function listScrollOffset(
  selected: number,
  viewport: number,
  total: number,
): number {
  if (total <= viewport) return 0;
  let start = 0;
  if (selected >= viewport) start = selected - viewport + 1;
  return Math.min(start, total - viewport);
}
