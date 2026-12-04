/* ─── GraphQL entity types matching the Apollo Server schema ─── */

/* ─── GeoJSON ─── */

export interface GeoJSONPoint {
  type: "Point";
  coordinates: [number, number]; // [longitude, latitude]
}

export interface GeoJSONGeometry {
  type: string; // "Point" | "Polygon" | "MultiPolygon" | etc.
  coordinates: unknown;
}

/* ─── Shared sub-types ─── */

export interface GqlDataSource {
  id: string;
  name: string;
  type: string;
  baseUrl?: string | null;
  infoUrl?: string | null;
}

export interface GqlLocationMetadata {
  type: string;
  data: Record<string, unknown>;
}

export interface GqlLocation {
  id: string;
  name: string;
  level: number;
  geoId?: string | null;
  ancestorIds?: string[];
  geometry: GeoJSONGeometry | null | undefined;
  /** Direct parent location (A1 state for an A2 district, country for an A1 state). */
  parent?: { id: string; name: string } | null;
  /** Provenance of the location's geometry - 'landmark-geocoded' means the
   *  point was resolved from a landmark/place name in signal text via the
   *  geoparser, so its `name` field is meaningful for display (e.g.,
   *  "Nyala Airport") and should be shown instead of the A2 parent. */
  pointType?: string | null;
  population?: string | null;
  metadata?: GqlLocationMetadata[] | null;
  ancestors?: Array<{ id: string; name: string; level: number; population?: string | null; metadata?: GqlLocationMetadata[] | null }>;
}

/* ─── Signal ─── */

export interface GqlSignal {
  id: string;
  source: GqlDataSource;
  title: string | null;
  description: string | null;
  severity: number | null;
  url: string | null;
  publishedAt: string;
  collectedAt: string;
  media?: string[] | null;
  originLocation: GqlLocation | null;
  destinationLocation: GqlLocation | null;
  generalLocation: GqlLocation | null;
  events: Array<{ id: string }>;
  /** Other sites the text names, beside the primary location (clear-api
   *  ADR-0025). Only the signal and event detail queries ask for them. */
  otherSites?: GqlSignalSite[];
}

/** Signal detail - richer events list returned by the `signal(id)` query */
export interface GqlSignalDetail extends Omit<GqlSignal, "events"> {
  events: Array<{
    id: string;
    title: string | null;
    types: string[];
    rank: number;
    severity: number | null;
    firstSignalCreatedAt: string;
    signals: Array<{
      id: string;
      title: string | null;
      description: string | null;
      publishedAt: string;
      source: { id: string; name: string; type: string };
    }>;
  }>;
  /** Open Location challenge when clear-api exposes Signal.locationChallenge. */
  locationChallenge?: GqlSignalLocationChallenge | null;
}

/** An other site of a signal. Grouping reads the primary location only. */
export interface GqlSignalSite {
  /** The name as the signal's text gives it. */
  name: string | null;
  kind: "NAMED_SITE";
  location: Pick<GqlLocation, "id" | "name" | "level" | "geometry">;
}

/**
 * Location challenge (+ optional correction) queued for consideration.
 * See docs/clear-api-location-challenge.md.
 */
export interface GqlSignalLocationChallenge {
  id: string;
  signalId: string;
  status: string;
  note: string | null;
  proposedLng: number | null;
  proposedLat: number | null;
  proposedName: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  hasProposedPoint: boolean;
}

/** Who filed a Location challenge (clear-api `SignalLocationChallengeOrigin`). */
export type LocationChallengeOrigin = "PERSON" | "PIPELINE";

/** An open Location challenge as its decider reads it in the Inbox (clear-api
 *  `signalLocationChallengesToDecide`). */
export interface GqlLocationChallengeToDecide extends GqlSignalLocationChallenge {
  teamId: string | null;
  /** Who filed it: a person in the app, or the pipeline when the place a
   *  Signal's text names is in another state than the point its source sent. */
  origin: LocationChallengeOrigin;
  /** The filer's name. For origin PIPELINE it is the pipeline's service
   *  user: show "CLEAR pipeline" instead. */
  createdByName: string | null;
  /** The team it was filed for, with its area (no locations = global
   *  monitoring). Null for a challenge filed before teams were recorded. */
  team: { id: string; name: string; locations: { id: string }[] } | null;
  signal: {
    id: string;
    title: string | null;
    generalLocation: GqlLocation | null;
    originLocation: GqlLocation | null;
    destinationLocation: GqlLocation | null;
  };
  /** The admin area the proposed point falls in; null for a bare challenge. */
  proposedPlacement: {
    id: string;
    name: string;
    level: number;
    ancestors: { id: string; name: string; level: number }[];
  } | null;
}

/* ─── Unresolved place names (clear-api ADR-0019) ─── */

export type GqlUnresolvedPlaceNameStatus = "OPEN" | "RESOLVED" | "NOT_A_PLACE" | "AMBIGUOUS";

/** One Signal that named an unresolved place name. */
export interface GqlUnresolvedPlaceNameSignal {
  signalId: string;
  /** The spelling in this Signal. */
  nameAsWritten: string;
  /** NO_MATCH: no gazetteer candidate. OUTSIDE_AREA: one exists outside the Signal's area. */
  reason: "NO_MATCH" | "OUTSIDE_AREA";
  seenAt: string;
  relocatedAt: string | null;
  /** The area the pipeline chose for the Signal. */
  areaLocation: { id: string; name: string; level: number } | null;
  /** Null when the reader may not read the Signal. */
  signal: { id: string; title: string | null; description: string | null; publishedAt: string | null } | null;
}

/** A place name geocoding could not place, as its decider reads it in the
 *  Inbox (clear-api `unresolvedPlaceNames`). One row per country, spelling
 *  and state. */
export interface GqlUnresolvedPlaceName {
  id: string;
  nameNorm: string;
  nameAsWritten: string;
  nameAr: string | null;
  countryCode: string;
  stateLocationId: string | null;
  countryLocationId: string | null;
  stateLocation: { id: string; name: string; level: number } | null;
  status: GqlUnresolvedPlaceNameStatus;
  signalCount: number;
  firstSeenAt: string;
  lastSeenAt: string;
  /** Up to 5, newest first. */
  signals: GqlUnresolvedPlaceNameSignal[];
  /** The outcome of the row's newest place proposal; null when it has none.
   *  Read only behind the `place_research` flag, so absent without it. */
  researchOutcome?: GqlPlaceNameProposal["outcome"] | null;
  /** Whether a place research Task of the row is PENDING or LEASED. Read
   *  only behind the `place_research` flag. */
  researchOpen?: boolean;
}

/** The typed result of one place research Task (clear-api
 *  `PlaceNameProposal`, ADR-0019): where a Worker says the name is. A person
 *  decides; the Worker never resolves a name. */
export interface GqlPlaceNameProposal {
  id: string;
  outcome: "found" | "not_found" | "not_a_place";
  /** Null unless the outcome is `found`. */
  latitude: number | null;
  longitude: number | null;
  nameFound: string | null;
  confidence: "high" | "medium" | "low" | null;
  reason: string;
  sources: { url: string; quote: string }[];
  createdAt: string;
}

/** Place research on one queue row (clear-api `PlaceNameResearch`). */
export interface GqlPlaceNameResearch {
  /** PENDING (waits for a Worker) or LEASED (a Worker has it). Null when no
   *  Task is open. */
  taskStatus: "PENDING" | "LEASED" | null;
  /** The newest Task of the row in any status. */
  latestTask: { id: string; status: string; createdAt: string } | null;
  /** The newest proposal of the row. */
  proposal: GqlPlaceNameProposal | null;
}

/** A spelling that CLEAR maps to one of its own locations (clear-api
 *  `PlaceAlias`, ADR-0019). */
export interface GqlPlaceAlias {
  id: string;
  nameNorm: string;
  /** The spelling to show. */
  nameDisplay: string;
  countryCode: string;
  /** Null: the alias applies in the whole country. */
  scopeLocationId: string | null;
  scopeLocation: { id: string; name: string } | null;
  locationId: string;
  location: { id: string; name: string; level: number; ancestors: { id: string; name: string; level: number }[] } | null;
  source: "REVIEW" | "SEED" | "MANUAL";
  createdByName: string | null;
  createdAt: string;
  note: string | null;
  /** Whether the reader may change or delete it. */
  canEdit: boolean;
}

/** A country an alias can belong to, with the states it can be scoped to. */
export interface PlaceAliasCountry {
  countryCode: string;
  name: string;
  countryLocationId: string | null;
  states: { id: string; name: string }[];
}

/** A place a queued name can mean (clear-api `placeNameSuggestions`). */
export interface GqlPlaceNameSuggestion {
  kind: "GEONAMES" | "LOCATION";
  geonamesId: number | null;
  locationId: string | null;
  name: string;
  /** A CLEAR location's level: 2 district, 4 landmark. */
  level: number | null;
  featureClass: string | null;
  featureCode: string | null;
  latitude: number;
  longitude: number;
  score: number;
  insideArea: boolean | null;
  distanceKm: number | null;
}

/* ─── Event ─── */

export interface GqlEvent {
  id: string;
  title: string | null;
  description: string | null;
  /** Free-text category tags e.g. "WASH", "Conflict", "Displacement" */
  types: string[];
  /** Severity score 1-5 from pipeline classification */
  severity: number | null;
  /** Relative urgency score (0-1) */
  rank: number;
  validFrom: string;
  validTo: string;
  firstSignalCreatedAt: string;
  lastSignalCreatedAt: string;
  populationAffected: string | null;
  populationDisplaced: string | null;
  casualties: number | null;
  originLocation: GqlLocation | null;
  destinationLocation: GqlLocation | null;
  generalLocation: GqlLocation | null;
  /**
   * Location of the event's first signal (origin → destination → general cascade).
   * Preferred map-marker point from clear-api — avoids nesting every signal's geometries.
   */
  representativePoint?: GqlLocation | null;
  signals: GqlSignal[];
  /** Non-empty = this event has been flagged as an alert. `createdAt` is only on the detail query. */
  alerts: Array<{ id: string; status: string; createdAt?: string | null }>;
}

/* ─── Tasks, proposed signals and computed ImpactPriors (clear-api ADR-0010) ─── */

export type GqlTaskStatus = "PENDING" | "LEASED" | "COMPLETED" | "FAILED" | "CANCELLED";

/** One unit of Worker-performed work about an Event (first kind: `event.impact_prior`). */
export interface GqlTask {
  id: string;
  /** `event.impact_prior.web` (the web Worker's "Web search"), … — a Worker
   * claims by exact kind. Older kinds (`event.impact_prior`,
   * `event.impact_prior.clear`) may remain in an Event's history. */
  kind: string;
  /** Shared by the Tasks one request fanned out into (one per source kind). */
  requestId: string;
  subjectType: string;
  subjectId: string;
  status: GqlTaskStatus;
  origin: "user" | "rule" | "api";
  requesterId: string | null;
  requester: { id: string; name: string | null } | null;
  /** The Worker (a service user) holding or last holding the lease — who did the work. */
  leaseOwner: { id: string; name: string | null } | null;
  teamId: string | null;
  attempts: number;
  maxAttempts: number;
  /** Requester and platform admins only; null for everyone else. */
  lastError: string | null;
  cancelRequestedAt: string | null;
  /** `produced` | `no_prior_found` | `no_new_cases` for an enrichment Task; null until completed. */
  outcome: string | null;
  model: string | null;
  costUsd: number | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type GqlCaseProposalState = "proposed" | "accepted" | "rejected";

/** One figure a case's source gives, on one of the Domain Ontology's seven
 * metric types (`people_affected`, `people_displaced_new`, …). */
export interface GqlCaseFigure {
  metric: string;
  value: number;
  lowerBound?: number | null;
  upperBound?: number | null;
  unit?: string | null;
  populationGroup?: string | null;
}

/** One historical case a web Worker found while enriching an Event
 * (clear-api V4): the unit a decider accepts or rejects, one by one. */
export interface GqlCaseProposal {
  id: string;
  /** The Event whose enrichment request produced the case. */
  eventId: string;
  taskId: string;
  state: GqlCaseProposalState;
  sourceUrl: string;
  /** The source's own words, verbatim. */
  quote: string;
  /** When the incident happened (valid time). */
  occurredAt: string;
  locationLabel: string;
  locationId: string | null;
  hazardType: string;
  geographicScope: string;
  figures: GqlCaseFigure[];
  /** The CLEAR Event this case describes, when CLEAR already holds it. */
  matchedEventId: string | null;
  methodVersion: string;
  decidedById: string | null;
  decidedAt: string | null;
  decisionRationale: string | null;
  /** What accepting wrote into CLEAR: the Signal, and the Event it sits on
   * (the matched one or a new historical Event). */
  resultSignalId: string | null;
  resultEventId: string | null;
  createdAt: string;
}

export type GqlCaseProposalDecision = "accepted" | "rejected";

/** An Inbox Review item: a proposed case with the Event whose enrichment
 * produced it, as clear-api's `caseProposals(state: proposed)` returns it. */
export interface GqlReviewCaseProposal extends GqlCaseProposal {
  event: { id: string; title: string | null; types: string[] };
}

/** What has typically happened before, computed on read from CLEAR's
 * accepted history (clear-api V4, `Event.computedImpactPriors`): one per
 * hazard × metric × population group × unit with any history. Nothing to
 * review. */
export interface GqlComputedImpactPrior {
  hazardType: string;
  countryLocationId: string;
  horizonYears: number;
  metric: string;
  populationGroup: string | null;
  /** Lower-cased; null when the figures state none (people). */
  unit: string | null;
  /** The median of the historical figures. */
  centralValue: number;
  lowerBound: number;
  upperBound: number;
  /** How many historical Events it rests on. */
  numberOfCases: number;
  /** Below three cases: a starting point, not a basis. */
  lowConfidence: boolean;
  eventIds: string[];
  estimateIds: string[];
  methodVersion: string;
}

/* ─── Notifications ─── */

export type GqlNotificationStatus = "PENDING" | "DELIVERED" | "FAILED" | "READ";

/** An in-app notification row for the signed-in user (clear-api
 * `notifications`). Task outcomes arrive as `notificationType: "task"` with
 * `actionUrl: /event/{id}` (clear-api ADR-0010, V2). */
export interface GqlNotification {
  id: string;
  message: string;
  notificationType: string;
  actionUrl: string | null;
  actionText: string | null;
  status: GqlNotificationStatus;
  createdAt: string;
  updatedAt: string;
}

/* ─── Comments ─── */

export interface GqlCommentUser {
  id: string;
  name: string | null;
  image: string | null;
}

export interface GqlUserComment {
  id: string;
  comment: string;
  createdAt: string;
  isCommentReply: boolean;
  repliedToCommentId: string | null;
  user: GqlCommentUser;
  tags: Array<{ user: GqlCommentUser }>;
}

/* ─── Alert ─── */

export interface GqlAlert {
  id: string;
  event: GqlEvent;
  status: "draft" | "published" | "archived";
  /** When the alert was raised. Not every query selects it. */
  createdAt?: string;
  /** Same first-signal location as `event.representativePoint` (clear-api convenience). */
  representativePoint?: GqlLocation | null;
}

/* ─── Crisis ─── */

export interface GqlCrisis {
  id: string;
  title: string | null;
  summary: string | null;
  severity: number;
  generalLocation: GqlLocation | null;
  events: Array<{
    id: string;
    title?: string | null;
    description?: string | null;
    types: string[];
    severity?: number | null;
    rank?: number;
    firstSignalCreatedAt?: string;
    lastSignalCreatedAt?: string;
    representativePoint?: GqlLocation | null;
    generalLocation?: GqlLocation | null;
    originLocation?: GqlLocation | null;
    destinationLocation?: GqlLocation | null;
    signals?: GqlSignal[];
    alerts?: Array<{ id: string; status: string }>;
  }>;
}

/* ─── Ground staging tier (hotline threads, reviewed in the Inbox) ─── */

/** Message classification labels ("unclassified" = pipeline hasn't labeled yet). */
export const GROUND_CLASSIFICATIONS = [
  "field_report",
  "news_digest",
  "operational",
  "chatter",
] as const;
export type GroundClassification = (typeof GROUND_CLASSIFICATIONS)[number];

export interface GqlGroundSource {
  id: string;
  name: string;
  /** "staff_group" | "partner_group" | "hotline". */
  kind: string;
  /** Global roles allowed to review threads from this source. */
  reviewerRoles: string[];
  privacyDefault: string;
  isActive: boolean;
}

export interface GqlGroundThread {
  id: string;
  groundSourceId: string;
  title: string | null;
  /** "reported" | "updated" | "confirmed" | "corrected" | "retracted". */
  lifecycleState: string;
  /** "unverified" | "approved_private" | "approved_public" | "rejected". */
  reviewState: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  /** "spam" | "not_report" | "unusable" | "duplicate" while rejected, else null. */
  rejectReason: string | null;
  promotedSignalId: string | null;
  createdAt: string;
}

export interface GqlGroundThreadDetail extends GqlGroundThread {
  source: GqlGroundSource;
  messages: GqlGroundMessage[];
}

/**
 * A staged ground message. PRIVATE TIER: `senderName` is not rendered
 * anywhere (the Inbox shows only the pseudonymous intake ref), and never
 * goes into anything promoted to the signals graph. Text is phone-number-redacted
 * at persistence by clear-api.
 */
export interface GqlGroundMessage {
  id: string;
  groundSourceId: string;
  externalId: string;
  sentAt: string;
  /** Pseudonymous per-(source, sender) ref, e.g. "s_ab12cd34". */
  senderRef: string;
  /** Raw sender display name. Private tier only. */
  senderName: string | null;
  text: string;
  mediaKeys: string[];
  mediaRefs: string[];
  omittedMediaCount: number;
  classification: string | null;
  uncertainty: string | null;
  isEdited: boolean;
  threadId: string | null;
}

/** Ground message as the hotline inbox receives it: presigned media URLs
 * (1 h expiry, generated at read time) and NO senderName. Hotline sources
 * store no name, and the private-tier field must not travel to the inbox
 * client even as null. */
export type GqlGroundInboxMessage = Omit<GqlGroundMessage, "senderName"> & {
  mediaUrls: string[];
  /** True when any attachment is a voice note. Set at ingest, so it is
   * true even while the voice media is still being stored. */
  hasVoice: boolean;
  /** Machine transcript of the message's voice note(s); null until the
   * pipeline transcribes it, always null without a voice note. */
  transcript: string | null;
  /** Language of `text` detected at intake ("ar", "en", "fr", "es"); null
   * when unknown (clear-api#627), and always null while the
   * `hotline_translation` flag is off (not selected then). */
  language: string | null;
  /** Set when clear-pipeline's enrichment drain (classification + thread
   * draft) gave up on the message. While set the message is out of the
   * queue for good; retryGroundMessage(stage: ENRICH) clears it. */
  enrichFailedAt: string | null;
  /** Last enrichment error (truncated, phone-redacted). */
  enrichError: string | null;
  /** Set when the transcription drain gave up on the voice note. The
   * message then also leaves the enrichment queue (nothing to classify);
   * retryGroundMessage(stage: TRANSCRIBE) clears it. */
  transcribeFailedAt: string | null;
  /** Last transcription error (truncated, phone-redacted). */
  transcribeError: string | null;
};

/** Ground thread as the hotline inbox receives it: the base fields plus the
 * hotline-enrichment drafts. Drafts are LLM suggestions (never applied
 * automatically); every one is null until the enrichment job has run. */
export interface GqlGroundInboxThread extends GqlGroundThread {
  draftTitle: string | null;
  /** 1-5. */
  draftSeverity: number | null;
  /** `locations` row id (any admin level, incl. L3/L4 landmarks). */
  draftLocationId: string | null;
  draftDisasterType: string | null;
}

/** Hotline inbox payload: every hotline source with its open (unverified)
 * threads and all staged messages, joined client-side. */
export interface GqlHotlineInbox {
  sources: GqlGroundSource[];
  threads: GqlGroundInboxThread[];
  messages: GqlGroundInboxMessage[];
}

/* ─── Severity helpers ─── */

/** Map severity (1-5) to a UI severity bucket. Null/undefined = pipeline hasn't set it yet. */
export function mapSeverity(severity: number | null | undefined): "critical" | "high" | "medium" | "low" | "unknown" {
  if (severity == null) return "unknown";
  if (severity >= 5) return "critical";
  if (severity >= 4) return "high";
  if (severity >= 3) return "medium";
  return "low";
}

/** Map severity (1-5) to a display colour. */
export function severityColor(severity: number | null | undefined): string {
  if (severity == null) return "#A3A3A3";
  if (severity >= 5) return "#DC2626";
  if (severity >= 4) return "#D97706";
  if (severity >= 3) return "#F59E0B";
  return "#059669";
}
