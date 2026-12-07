/**
 * Feature flag registry.
 *
 * Most entries gate a top-level nav item (they carry a `route`). Entries
 * without a `route` gate something within a page (e.g. the Event page's
 * enrichment) — the component reads the flag via `useFeatureEnabled(key)`.
 *
 * Tier 1 = Core (always on, non-toggleable)
 * Tier 2 = High priority
 * Tier 3 = Medium priority
 * Tier 4 = Lower priority
 */

export interface FeatureFlagDefinition {
  key: string;
  label: string;
  description: string;
  tier: 1 | 2 | 3 | 4;
  defaultEnabled: boolean;
  route?: string;
}

export const FEATURE_FLAGS: FeatureFlagDefinition[] = [
  // Tier 1 - Core (always on)
  {
    key: "overview",
    label: "Overview",
    description: "Main dashboard with crisis stats and alerts",
    tier: 1,
    defaultEnabled: true,
    route: "/dashboard",
  },

  // Tier 2 - High Priority
  {
    key: "detection",
    label: "Detection",
    description: "Live alerts, data sources, alert rules, and history",
    tier: 2,
    defaultEnabled: true,
    route: "/detection",
  },
  {
    key: "crisis_map",
    label: "Map",
    description: "Interactive map with crisis markers and data layers",
    tier: 2,
    defaultEnabled: true,
    route: "/map",
  },

  // Tier 3 - Medium Priority
  {
    key: "operations",
    label: "Operations",
    description:
      "Active operations, response strategy, and resource coordination",
    tier: 3,
    defaultEnabled: true,
    route: "/operations",
  },
  {
    key: "cash_assistance",
    label: "Cash Assistance",
    description: "Cash mapping, assessment, and distribution management",
    tier: 3,
    defaultEnabled: true,
    route: "/cash",
  },

  // Tier 4 - Lower Priority
  {
    key: "detection_basemaps",
    label: "Detection basemaps",
    description: "Choose Simple, Topography or Satellite on the Detection map.",
    tier: 4,
    defaultEnabled: false,
  },
  {
    key: "knowledge_hub",
    label: "Knowledge Hub",
    description: "Document library and contacts panel",
    tier: 4,
    defaultEnabled: true,
    route: "/knowledge",
  },
  {
    key: "agent",
    label: "CLEAR Agent",
    description:
      "The CLEAR Agent: the Agent drawer on every page and the Agent page. Answers from NRC Find; Threads are stored as Conversations in clear-api under a daily Agent budget.",
    tier: 4,
    defaultEnabled: false,
    route: "/agent",
  },

  {
    key: "hotline_inbox",
    label: "Hotline Inbox",
    description:
      "WhatsApp hotline triage inbox (admin only for now). UI-only gate; clear-api's admin/analyst role check on ground queries is the backend enforcement. Owner: James. Remove once the hotline is Verified in production ([EPIC] WhatsApp Hotline V1).",
    tier: 2,
    defaultEnabled: false,
    route: "/inbox",
  },

  // ── Sub-tab flags (gate a tab within a page, not a nav route — no `route`) ──
  {
    key: "hotline_translation",
    label: "Hotline translation",
    description:
      "On-demand translation of hotline messages in the Hotline Inbox (needs `hotline_inbox`), into the reader's language. Turn on only where clear-api has on-demand translation (clear-api#627) and the pipeline's translate drain (clear-pipeline#626) are live: while on, the inbox asks clear-api for each message's detected language, and an API without it fails the whole inbox. Enforced in the ground router, not only the UI, so turning it off also contains a rollback without a deploy.",
    tier: 4,
    defaultEnabled: false,
  },
  {
    key: "event_enrichment",
    label: "Event enrichment",
    description:
      "The Request enrichment action on the Event page and its Enrichment section: a user with escalate rights asks clear-api's Task Workers to look for past cases like this Event (today a web search, whose cases come back as proposed signals), and the section shows the ImpactPrior computed from CLEAR's accepted history (what has typically happened before for this hazard and country, clear-api ADR-0010). UI-only gate; clear-api's requestEventEnrichment guard and daily cap are the enforcement.",
    tier: 4,
    defaultEnabled: false,
  },
  {
    key: "impact_prior_review",
    label: "Proposed signal review",
    description:
      "Review items in the Inbox: the proposed signals an Event enrichment's web search found (clear-api CaseProposals, ADR-0010; one Accept / Reject each, grouped under their Event) listed beside hotline threads for admins and analysts to decide, the same decision controls in the Event page's Enrichment section, the Inbox badge and the notifications bell. The key keeps its old name so stored flag values carry over. UI-only gate; clear-api's caseProposals and decideCaseProposal guards are the enforcement.",
    tier: 4,
    defaultEnabled: false,
  },
  {
    key: "agent_clear_data",
    label: "CLEAR Agent: CLEAR data and navigation",
    description:
      "Lets the CLEAR Agent (needs `agent`) answer from CLEAR's own data (Signals, Events, Alerts, Crises, situation analyses, knowledge base) through the curated clear-mcp tools, see the user's Current view, and move the app with Agent navigation (always announced, with Back). Enforced in /api/agent, not only the UI. Off: the Agent answers from NRC Find only, as in V1.",
    tier: 4,
    defaultEnabled: false,
  },
  {
    key: "usage_analytics",
    label: "Usage analytics",
    description:
      "Loads self-hosted Umami page views and allowlisted usage events (src/lib/analytics) for signed-in users. Also needs NEXT_PUBLIC_UMAMI_HOST_URL and NEXT_PUBLIC_UMAMI_WEBSITE_ID baked into the image. Global admins and users who opted out on their Profile are never tracked.",
    tier: 4,
    defaultEnabled: false,
  },
  {
    key: "overview_world_map",
    label: "Overview world map",
    description:
      "Turns the Overview into a world map of the countries where NRC has a country office: a tint and an NRC logo each (at the capital, Port Sudan for Sudan), and no Detection markers, layers or team boundaries. Clicking a country zooms to it, highlights it and opens a panel with INFORM Risk, the country analysis (team scope only), HDX HAPI humanitarian figures and ACAPS crisis severity, without changing the working country. Public data only (src/lib/data/nrc-operating-countries.ts). UI-only gate.",
    tier: 4,
    defaultEnabled: false,
  },
  {
    key: "place_research",
    label: "Place research",
    description:
      "In the Inbox Places pane: the Research this place button, the research state, and the researched suggestion with its sources. In the Places queue list: the research badge on each row and the research filter. A Worker researches the name; a person still decides. Needs a place research Worker on the environment (clear-api kind place_name.locate.web). UI-only gate.",
    tier: 4,
    defaultEnabled: false,
  },
  {
    key: "map_v2",
    label: "Map v2",
    description:
      "Rebuilt map at /map-v2, in progress (src/containers/map). Not in the nav. The route returns 404 while this is off.",
    tier: 4,
    defaultEnabled: false,
  },
  {
    key: "crisis",
    label: "Crises",
    description:
      "Crisis records: the Crises list at /crises (nav item), Create crisis and Add to crisis on the Detection bulk bar and the Event page, the Map's Crisis marker view, and /crisis/<id>. Off: all of these are hidden and the pages return 404; existing crises stay in clear-api. Not the map-v2 Crisis layer, which filters by crisis type.",
    tier: 3,
    defaultEnabled: true,
    route: "/crises",
  },
];

export const TIER_LABELS: Record<number, string> = {
  1: "Core",
  2: "High Priority",
  3: "Medium Priority",
  4: "Lower Priority",
};

/** Build default flags map from the registry */
export function getDefaultFlags(): Record<string, boolean> {
  return Object.fromEntries(
    FEATURE_FLAGS.map((f) => [f.key, f.defaultEnabled]),
  );
}
