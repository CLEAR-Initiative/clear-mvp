/**
 * Cycle updates for the What's new page, read from the private Sanity dataset
 * that only this server can see (decision D-0267). The website's Studio edits
 * them in its "App" workspace.
 */

export interface CycleUpdateItem {
  key: string;
  title: string;
  body: string | null;
  /** An in-app path such as `/detection`; anything else is dropped. */
  href: string | null;
  image: { url: string; alt: string } | null;
}

export interface CycleUpdate {
  id: string;
  title: string;
  startsOn: string | null;
  endsOn: string;
  intro: string | null;
  items: CycleUpdateItem[];
}

export interface SanityReadConfig {
  projectId: string;
  dataset: string;
  token: string;
}

const API_VERSION = "v2026-10-30";
const SANITY_CDN = "https://cdn.sanity.io/";

export const CYCLE_UPDATES_QUERY = `*[_type == "cycleUpdate" && !(_id in path("drafts.**"))]{
  _id, title, startsOn, endsOn, intro,
  items[]{ _key, title, body, href, "imageUrl": image.asset->url, "imageAlt": image.alt }
}`;

function text(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

const CHECK_ORIGIN = "https://clear-app.invalid";

/**
 * An in-app path, or null. Backslashes and control characters are rejected
 * outright (browsers strip or rewrite them, e.g. "/\t/evil.example" becomes
 * "//evil.example"); the rest must resolve to the app's own origin.
 * The Studio's `href` validation in clear-website
 * studio/schemaTypes/documents/cycle-update.ts mirrors this rule.
 */
function inAppHref(value: unknown): string | null {
  const href = text(value);
  if (!href || !href.startsWith("/") || /[\\\u0000-\u001f\u007f]/.test(href)) return null;
  try {
    const url = new URL(href, CHECK_ORIGIN);
    // Normalising can turn "/a/..//x" into "//x", which names another host.
    if (url.origin !== CHECK_ORIGIN || url.pathname.startsWith("//")) return null;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}

/** A real calendar day as "YYYY-MM-DD", or null. */
function calendarDay(value: unknown): string | null {
  const day = text(value);
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const date = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(day) ? day : null;
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function parseItem(raw: unknown): CycleUpdateItem | null {
  const item = record(raw);
  const title = text(item?.title);
  const key = text(item?._key);
  if (!item || !title || !key) return null;
  const imageUrl = text(item.imageUrl);
  return {
    key,
    title,
    body: text(item.body),
    href: inAppHref(item.href),
    image: imageUrl?.startsWith(SANITY_CDN) ? { url: imageUrl, alt: text(item.imageAlt) ?? "" } : null,
  };
}

function parseDoc(raw: unknown): CycleUpdate | null {
  const doc = record(raw);
  const id = text(doc?._id);
  const title = text(doc?.title);
  const endsOn = calendarDay(doc?.endsOn);
  if (!doc || !id || !title || !endsOn) return null;
  const startsOn = calendarDay(doc.startsOn);
  const items = Array.isArray(doc.items) ? doc.items : [];
  return {
    id,
    title,
    startsOn: startsOn && startsOn <= endsOn ? startsOn : null,
    endsOn,
    intro: text(doc.intro),
    items: items.map(parseItem).filter((i): i is CycleUpdateItem => i !== null),
  };
}

/** Shape Sanity's query result for the page, newest Cycle first. */
export function parseCycleUpdates(result: unknown): CycleUpdate[] {
  if (!Array.isArray(result)) return [];
  return result
    .map(parseDoc)
    .filter((u): u is CycleUpdate => u !== null)
    .sort((a, b) => b.endsOn.localeCompare(a.endsOn));
}

/**
 * Read every published Cycle update. Returns an empty list when the token is
 * not set, so an environment without Sanity shows the empty state.
 */
export async function fetchCycleUpdates(
  config: SanityReadConfig,
  fetchFn: typeof fetch = fetch,
): Promise<CycleUpdate[]> {
  if (!config.projectId || !config.dataset || !config.token) return [];
  const url = new URL(
    `https://${config.projectId}.api.sanity.io/${API_VERSION}/data/query/${config.dataset}`,
  );
  url.searchParams.set("query", CYCLE_UPDATES_QUERY);
  const response = await fetchFn(url.toString(), {
    headers: { Authorization: `Bearer ${config.token}` },
    next: { revalidate: 300 },
  } as RequestInit);
  if (!response.ok) {
    throw new Error(`Sanity query failed: ${response.status}`);
  }
  const body = (await response.json()) as { result?: unknown };
  return parseCycleUpdates(body.result);
}
