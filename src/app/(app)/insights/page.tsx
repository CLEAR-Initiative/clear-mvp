import { redirect } from "next/navigation";
import { NAV_ROUTES } from "~/lib/nav-routes";
import { toUrlSearchParams, withQuery, type PageSearch } from "~/lib/search-params";

/**
 * Old address for Analysis. The page lives at /analysis. A link that still
 * names the opened record `insights=` or `automation=` is rewritten to `analysis=`.
 */
export default async function InsightsPage({ searchParams }: { searchParams: Promise<PageSearch> }) {
  const params = toUrlSearchParams(await searchParams);
  const legacy = params.get("analysis") ? null : (params.get("insights") ?? params.get("automation"));
  params.delete("insights");
  params.delete("automation");
  if (legacy) params.set("analysis", legacy);
  redirect(withQuery(NAV_ROUTES.analysis, params));
}
