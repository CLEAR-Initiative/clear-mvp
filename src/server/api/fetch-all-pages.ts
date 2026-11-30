/** clear-api's MAX_LIMIT in src/resolvers/pagination.resolver.ts; larger limits are clamped silently. */
export const API_PAGE_MAX = 100;
const CONCURRENCY = 6;

export interface PaginatedResult<T> {
  items: T[];
  totalCount: number;
  hasMore: boolean;
}

type FetchPage<T> = (offset: number, limit: number) => Promise<{ items: T[]; totalCount: number }>;

export async function fetchAllPages<T extends { id: string }>(fetchPage: FetchPage<T>): Promise<T[]> {
  const first = await fetchPage(0, API_PAGE_MAX);
  const step = first.items.length;
  if (step === 0 || step >= first.totalCount) return first.items;

  const offsets: number[] = [];
  for (let offset = step; offset < first.totalCount; offset += step) offsets.push(offset);

  const pages: T[][] = new Array<T[]>(offsets.length);
  let next = 0;
  let failed = false;
  const worker = async () => {
    while (!failed && next < offsets.length) {
      const index = next++;
      try {
        pages[index] = (await fetchPage(offsets[index]!, API_PAGE_MAX)).items;
      } catch (error) {
        failed = true;
        throw error;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, offsets.length) }, worker));

  const seen = new Set<string>();
  const result: T[] = [];
  for (const item of [first.items, ...pages].flat()) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    result.push(item);
  }
  return result;
}
