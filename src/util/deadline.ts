/** Resolve when `task` settles, or return null after `ms` (does not abort in-flight I/O). */
export async function withDeadline<T>(
  ms: number,
  task: () => Promise<T>,
): Promise<T | null> {
  return Promise.race([
    task(),
    new Promise<null>((resolve) => {
      setTimeout(() => resolve(null), ms);
    }),
  ]);
}
