export type SourceErrorEvent = { sourceId?: unknown; tile?: unknown };

export function isSourceFailure(event: SourceErrorEvent, sourceId: string): boolean {
  return event.sourceId === sourceId && event.tile === undefined;
}
