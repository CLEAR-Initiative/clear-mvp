import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { readFeatureFlag } from "~/server/feature-flags";

/** Crisis pages are hidden when the `crisis` flag is off (Tickets #1246, #1810). */
export default async function CrisisLayout({ children }: { children: React.ReactNode }) {
  const cookie = (await headers()).get("cookie");
  const enabled = await readFeatureFlag("crisis", cookie ? { Cookie: cookie } : {});
  if (!enabled) notFound();

  return <>{children}</>;
}
