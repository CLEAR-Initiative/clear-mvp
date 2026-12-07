import { redirect } from "next/navigation";
import { toUrlSearchParams, withQuery, type PageSearch } from "~/lib/search-params";

/**
 * Old address for platform metrics. The page lives at /admin/metrics. It holds
 * its whole state in the query, so the query goes with it.
 */
export default async function OldMetricsPage({ searchParams }: { searchParams: Promise<PageSearch> }) {
  redirect(withQuery("/admin/metrics", toUrlSearchParams(await searchParams)));
}
