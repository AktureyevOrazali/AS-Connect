/** Full exports are loaded on demand; interactive lists only fetch one page. */
export async function collectPages<T>(load: (page: number) => Promise<{ items: T[]; total: number; limit: number }>): Promise<T[]> {
  const first = await load(1);
  const items = [...first.items];
  const pages = Math.ceil(first.total / first.limit);
  for (let page = 2; page <= pages; page += 4) {
    const batch = await Promise.all(Array.from({ length: Math.min(4, pages - page + 1) }, (_, index) => load(page + index)));
    items.push(...batch.flatMap(result => result.items));
  }
  return items;
}
