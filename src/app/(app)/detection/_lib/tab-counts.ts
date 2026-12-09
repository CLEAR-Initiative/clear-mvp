export type CountedTab = "alerts" | "events" | "signals";

/** The last count shown for each tab, with the filter scope it was counted for. */
export type TabCountMemory = Partial<Record<CountedTab, { scopeKey: string; count: number }>>;

/**
 * The count to show next to a tab label.
 *
 * A tab's count has two sources: the feed's own total while the tab is active,
 * and a `limit: 1` query while it is not. A tab switch swaps the source, and
 * the new one has no answer for a moment. Without a memory the count is
 * removed and drawn again, and the tabs to its right jump.
 *
 * `live` is the current source's answer, `null` while it loads. The memory
 * fills the gap, but only for the same scope: a count for other filters is
 * never shown.
 */
export function settleTabCount(
  memory: TabCountMemory,
  tab: CountedTab,
  scopeKey: string,
  live: number | null,
): number | null {
  if (live != null) {
    memory[tab] = { scopeKey, count: live };
    return live;
  }
  const last = memory[tab];
  return last && last.scopeKey === scopeKey ? last.count : null;
}
