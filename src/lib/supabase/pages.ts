/** Supabase returns at most 1,000 rows per request by default, without saying that more exist. */
const PAGE = 500;

/** Reads every row (up to `max`) page by page. The query must have a stable order. */
export async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>, max = 20_000): Promise<T[]> {
  const out: T[] = [];
  while (out.length < max) {
    const size = Math.min(PAGE, max - out.length);
    const { data, error } = await page(out.length, out.length + size - 1);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if ((data?.length ?? 0) < size) break;
  }
  return out;
}
