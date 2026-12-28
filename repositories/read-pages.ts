// A server cap can return fewer rows than requested. Advance by the actual
// page length and use the exact total to distinguish that from the last page.
// Callers must order by a unique key before applying the inclusive range.
export async function readPages<T>(
  read: (
    from: number,
    to: number
  ) => PromiseLike<{
    data: T[] | null;
    count: number | null;
    error: unknown;
  }>,
  limit = Infinity
): Promise<T[]> {
  const rows: T[] = [];
  while (rows.length < limit) {
    const { data, count, error } = await read(
      rows.length,
      Math.min(rows.length + 999, limit - 1)
    );
    if (error) throw error;
    if (count === null || !data || (!data.length && rows.length < count)) {
      throw new Error("Incomplete transaction query response");
    }
    rows.push(...data);
    if (rows.length >= count) return rows;
  }
  return rows;
}
