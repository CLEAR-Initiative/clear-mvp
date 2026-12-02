import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { readFeatureFlag } from "~/server/feature-flags";

/** The Crises list is hidden when the `crisis` flag is off (Ticket #1810). */
export default async function CrisesLayout({ children }: { children: React.ReactNode }) {
  const cookie = (await headers()).get("cookie");
  const enabled = await readFeatureFlag("crisis", cookie ? { Cookie: cookie } : {});
  if (!enabled) notFound();

  return <>{children}</>;
}
