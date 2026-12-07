/** A page's `searchParams` prop, once awaited. */
export type PageSearch = Record<string, string | string[] | undefined>;

/** The query a page was opened with, as URLSearchParams. A repeated key keeps every value. */
export function toUrlSearchParams(search: PageSearch): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) {
    if (typeof value === "string") params.append(key, value);
    else if (Array.isArray(value)) for (const item of value) params.append(key, item);
  }
  return params;
}

/** `path` with `params` as its query, or `path` alone when there are none. */
export function withQuery(path: string, params: URLSearchParams): string {
  const qs = params.toString();
  return qs ? `${path}?${qs}` : path;
}
