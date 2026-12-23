import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import type { GqlAlert, GqlEvent } from "~/lib/types/graphql";
import type { FeedItem } from "../_lib/detection-model";

vi.mock("next-intl", () => ({
  useTranslations: () => Object.assign((key: string) => key, { rich: (key: string) => key }),
  useFormatter: () => ({ number: String, relativeTime: () => "now", dateTime: () => "now" }),
  useNow: () => new Date("2026-12-23T12:00:00Z"),
  useLocale: () => "en",
}));
vi.mock("next/dynamic", () => ({ default: () => () => null }));
vi.mock("~/components/feature-flags-provider", () => ({ useFeatureEnabled: () => false }));
vi.mock("~/trpc/react", () => ({
  api: { auth: { me: { useQuery: () => ({ data: undefined }) } } },
}));
vi.mock("~/components/ui", () => ({ FeedToolbar: () => null }));
vi.mock("~/components/event-detail", () => ({ EventDetailDrawer: () => null }));
vi.mock("./event-bulk-bar", () => ({ EventBulkBar: () => null }));
vi.mock("~/app/(app)/map/_components/map-settings-popover", () => ({ MapSettingsPopover: () => null }));
vi.mock("~/app/(app)/map/_components/map-panel-bar", () => ({ MapPanelBar: () => null }));

const { EventsTab } = await import("./events-tab");
const { LiveAlertsTab } = await import("./live-alerts-tab");
const { FeedColumn } = await import("./map-first/feed-column");

const observers = new Set<FakeIntersectionObserver>();

class FakeIntersectionObserver {
  private targets = new Set<Element>();
  constructor(private callback: (entries: { isIntersecting: boolean }[]) => void) {
    observers.add(this);
  }
  observe(target: Element) {
    this.targets.add(target);
  }
  unobserve(target: Element) {
    this.targets.delete(target);
  }
  disconnect() {
    this.targets.clear();
    observers.delete(this);
  }
  reachEnd() {
    if ([...this.targets].some((target) => target.isConnected)) this.callback([{ isIntersecting: true }]);
  }
}

const scrollToEnd = () => act(() => [...observers].forEach((observer) => observer.reachEnd()));

const event = {
  id: "e1", title: "Flood in Kassala", description: null, severity: 3, types: ["fl"], signals: [],
  generalLocation: null, originLocation: null, destinationLocation: null, alerts: [],
  firstSignalCreatedAt: "2026-12-22T10:00:00Z", lastSignalCreatedAt: "2026-12-22T10:00:00Z",
} as unknown as GqlEvent;
const alert = { id: "a1", status: "published", event } as unknown as GqlAlert;
const item: FeedItem = {
  id: "e1", kind: "event", eventId: "e1", href: "/event/e1", title: "Flood in Kassala", description: null,
  severity: "medium", isAlert: false, source: "INSO", sources: ["INSO"], place: null, stateId: null, stateName: null,
  districtId: null, typeCodes: ["fl"], signalCount: 1, lastAt: "2026-12-22T10:00:00Z", firstAt: null, lng: null, lat: null,
};

interface FeedState {
  hasRows: boolean;
  onLoadMore: () => void;
}

const noop = () => undefined;
const shared = {
  isFetchingMore: false, hasMore: true, totalCount: 125, newCount: 0, onRefresh: noop,
};
const map = { mapMarkers: [], mapCenter: [30, 15] as [number, number], mapZoom: 5 };

const feeds: Record<string, (state: FeedState) => React.ReactElement> = {
  "desktop list": ({ hasRows, onLoadMore }) => (
    <FeedColumn
      {...shared} hidden={false} items={hasRows ? [item] : []} loading={!hasRows} onLoadMore={onLoadMore}
      narrowed={false} noun="events" scopeLabel="Sudan" dateControl={null} queryBar={null}
      sortChoices={[{ key: "newest", group: "activity", dir: "desc" }]} sortKey="newest" onSortChange={noop}
      timeMode="activity" typePaths={new Map()} selectedId={null} hoveredId={null} onSelect={noop} onHover={noop}
      recovery={null} onRecover={noop} refreshKey="INSO" freshIds={new Set()} checkedIds={[]} onToggleCheck={null}
      skeleton={null}
    />
  ),
  "mobile Events": ({ hasRows, onLoadMore }) => (
    <EventsTab
      {...shared} {...map} events={hasRows ? [event] : []} loading={!hasRows} onLoadMore={onLoadMore}
      sortOrder="newest" onSortChange={noop}
    />
  ),
  "mobile Alerts": ({ hasRows, onLoadMore }) => (
    <LiveAlertsTab
      {...shared} {...map} alerts={hasRows ? [alert] : []} alertsLoading={!hasRows} onLoadMore={onLoadMore}
      sortOrder="newest" onSortChange={noop}
    />
  ),
};

beforeEach(() => vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver));
afterEach(() => {
  cleanup();
  observers.clear();
  vi.unstubAllGlobals();
});

describe("loading the next page after a filter change", () => {
  it.each(Object.keys(feeds))("%s: still loads more once the cleared rows come back", (name) => {
    const onLoadMore = vi.fn();
    const show = (hasRows: boolean) => <MantineProvider>{feeds[name]!({ hasRows, onLoadMore })}</MantineProvider>;
    const { rerender } = render(show(true));
    scrollToEnd();
    expect(onLoadMore).toHaveBeenCalledTimes(1);

    rerender(show(false));
    rerender(show(true));
    scrollToEnd();
    expect(onLoadMore).toHaveBeenCalledTimes(2);
  });
});
