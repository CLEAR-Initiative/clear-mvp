"use client";

import type { CSSProperties } from "react";
import { useTranslations } from "next-intl";
import { IconAlertTriangle, IconMapPin, IconMapPinQuestion, IconWorld } from "@tabler/icons-react";
import type {
  CaseGroupEntry,
  HotlineEntry,
  InboxClassification,
  InboxFailure,
  LocationChallengeEntry,
  PlaceNameEntry,
} from "~/lib/hotline-inbox";
import type { PlaceResearchBadge } from "~/lib/place-names";

const STYLES: Record<InboxClassification, { bg: string; color: string }> = {
  field_report: { bg: "var(--color-critical-light)", color: "var(--color-critical)" },
  unclassified: { bg: "var(--color-warning-light)", color: "var(--color-warning)" },
  chatter:      { bg: "var(--color-bg-muted)",       color: "var(--color-text-muted)" },
  news_digest:  { bg: "var(--color-info-light)",     color: "var(--color-info)" },
  operational:  { bg: "var(--color-success-light)",  color: "var(--color-success)" },
};

const PILL: CSSProperties = {
  display: "inline-block",
  padding: "2px 8px",
  borderRadius: 999,
  fontSize: 11,
  fontWeight: 700,
  letterSpacing: "0.03em",
  textTransform: "uppercase",
  whiteSpace: "nowrap",
};

export function InboxClassificationPill({ value }: { value: InboxClassification }) {
  const t = useTranslations("inbox");
  const style = STYLES[value];
  return (
    <span
      data-testid="inbox-classification-pill"
      style={{ ...PILL, background: style.bg, color: style.color }}
    >
      {t(`classifications.${value}`)}
    </span>
  );
}

/** One line per failed stage, e.g. "Transcription: upstream timeout". */
export function useFailureSummary(): (failures: readonly InboxFailure[]) => string {
  const t = useTranslations("inbox");
  return (failures) =>
    failures.map((f) => `${t(`failure.stages.${f.stage}`)}: ${f.error ?? t("failure.noError")}`).join("\n");
}

/**
 * "Classification failed": the pipeline gave up on a message and it left
 * the queue for good. Outlined in the danger token so it reads apart from
 * both the warning-toned "Unclassified" (still queued) and the filled
 * field-report pill. The error text rides on the tooltip; the reading
 * pane shows it in full next to the Retry action.
 */
export function InboxFailedPill({ failures }: { failures: readonly InboxFailure[] }) {
  const t = useTranslations("inbox");
  const summary = useFailureSummary();
  return (
    <span
      data-testid="inbox-failed-pill"
      title={summary(failures)}
      style={{
        ...PILL,
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        padding: "1px 7px",
        border: "1px solid var(--color-critical)",
        background: "transparent",
        color: "var(--color-critical)",
      }}
    >
      <IconAlertTriangle size={11} aria-hidden />
      {t("failure.pill")}
    </span>
  );
}

/** The Review-item kind pill for an Event's proposed signals (web cases,
 * V4): what the row is, since it sits beside hotline threads in the same
 * list. */
export function InboxCasesPill() {
  const t = useTranslations("inbox");
  return (
    <span
      data-testid="inbox-kind-pill"
      data-kind="cases"
      style={{
        ...PILL,
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        padding: "1px 7px",
        background: "var(--color-info-light)",
        color: "var(--color-info)",
      }}
    >
      <IconWorld size={11} aria-hidden />
      {t("kinds.cases")}
    </span>
  );
}

/** The Review-item kind pill for a Location challenge on a Signal. */
export function InboxLocationPill() {
  const t = useTranslations("inbox");
  return (
    <span
      data-testid="inbox-kind-pill"
      data-kind="location_challenge"
      style={{
        ...PILL,
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        padding: "1px 7px",
        background: "var(--color-warning-light)",
        color: "var(--color-warning)",
      }}
    >
      <IconMapPin size={11} aria-hidden />
      {t("kinds.location")}
    </span>
  );
}

/** The Review-item kind pill for an unresolved place name. */
export function InboxPlacePill() {
  const t = useTranslations("inbox");
  return (
    <span
      data-testid="inbox-kind-pill"
      data-kind="place_name"
      style={{
        ...PILL,
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        padding: "1px 7px",
        background: "var(--color-info-light)",
        color: "var(--color-info)",
      }}
    >
      <IconMapPinQuestion size={11} aria-hidden />
      {t("kinds.place")}
    </span>
  );
}

type PillEntry =
  | Pick<HotlineEntry, "kind" | "classification" | "processing" | "failures">
  | Pick<CaseGroupEntry, "kind">
  | Pick<LocationChallengeEntry, "kind">
  | Pick<PlaceNameEntry, "kind">;

/** An entry's pills, per kind. A hotline thread: its classification, plus
 * the failed pill when the pipeline gave up on a message ("Unclassified"
 * is dropped once the entry has failed: the failed pill says why it has no
 * label). A case group or a Location challenge: its kind. */
export function InboxEntryPills({ entry }: { entry: PillEntry }) {
  if (entry.kind === "cases") return <InboxCasesPill />;
  if (entry.kind === "location_challenge") return <InboxLocationPill />;
  if (entry.kind === "place_name") return <InboxPlacePill />;
  const failed = entry.processing === "failed";
  return (
    <>
      {!(failed && entry.classification === "unclassified") && (
        <InboxClassificationPill value={entry.classification} />
      )}
      {failed && <InboxFailedPill failures={entry.failures} />}
    </>
  );
}

const RESEARCH_BADGE_STYLES: Record<PlaceResearchBadge, { bg: string; color: string }> = {
  running: { bg: "var(--color-info-light)", color: "var(--color-info)" },
  found: { bg: "var(--color-success-light)", color: "var(--color-success)" },
  not_found: { bg: "var(--color-bg-muted)", color: "var(--color-text-muted)" },
  not_a_place: { bg: "var(--color-bg-muted)", color: "var(--color-text-muted)" },
};

/** Where the place research of a queue row stands: a Task is open, or what
 * the newest place proposal says. Shown behind the `place_research` flag. */
export function InboxPlaceResearchBadge({ value }: { value: PlaceResearchBadge }) {
  const t = useTranslations("inbox");
  const style = RESEARCH_BADGE_STYLES[value];
  return (
    <span
      data-testid="inbox-place-research-badge"
      data-research={value}
      style={{ ...PILL, padding: "1px 7px", background: style.bg, color: style.color }}
    >
      {t(`place.research.badge.${value}`)}
    </span>
  );
}
