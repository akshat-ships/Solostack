// PostgREST can impose a smaller row cap than requested. Never mistake a
// short page, an out-of-order cursor or a lost result for an empty workspace.
export async function* pagesById<T extends { id: string }>(
  fetchPage: (after?: string) => Promise<{
    data: T[] | null;
    count: number | null;
    error: unknown;
  }>,
) {
  let cursor: string | undefined;
  let total: number | undefined;
  let seen = 0;
  const failure = "Unable to load the complete workspace.";
  for (;;) {
    const { data, count, error } = await fetchPage(cursor);
    if (error || !data) throw Error(failure);
    if (total === undefined) {
      if (count === null || !Number.isSafeInteger(count) || count < 0) throw Error(failure);
      total = count;
    }
    if ((!data.length && seen < total) || seen + data.length > total) throw Error(failure);
    for (const row of data) {
      if (!row.id || (cursor && row.id <= cursor)) throw Error(failure);
      cursor = row.id;
      seen++;
    }
    yield data;
    if (seen === total) return;
  }
}
