import { CONTEXTUAL_LAYERS, type ContextualLayerId } from "~/lib/contextual-layers";
import { graphqlFetch } from "~/server/api/graphql";
import { cached } from "./cache";
import { REDUCERS } from "./reducers";
import { keepCountryRound } from "./rounds";
import type { UnitCounts } from "./level-rule";
import type { ReducedRow, UnitIndex } from "./values";

const METADATA_QUERY = `
  query ContextualMetadata($type: String!) {
    allLocationMetadata(type: $type, current: true) {
      data
      location { id level ancestorIds }
    }
  }
`;

type RowStep = (rows: readonly ReducedRow[], index: UnitIndex) => ReducedRow[];

const ROW_STEPS: Partial<Record<ContextualLayerId, RowStep>> = {
  displacement: (rows, index) => keepCountryRound(rows, index.countryOf),
};

const UNIT_IDS_QUERY = `
  query ContextualUnitIds($level: Int) {
    locations(level: $level) {
      id
      ancestorIds
    }
  }
`;

interface GqlMetadataRow {
  data: unknown;
  location: { id: string; level: number; ancestorIds: string[] };
}

interface GqlUnitId {
  id: string;
  ancestorIds: string[];
}

export async function fetchReduced(id: ContextualLayerId, headers: Record<string, string>): Promise<ReducedRow[]> {
  const { type } = CONTEXTUAL_LAYERS[id];
  const rows = cached(`values:${type}`, async () => {
    const data = await graphqlFetch<{ allLocationMetadata: GqlMetadataRow[] }>(METADATA_QUERY, { type }, headers);
    const reduce = REDUCERS[id];
    return data.allLocationMetadata.map(({ data: blob, location }) => ({
      locationId: location.id,
      level: location.level,
      ancestorIds: location.ancestorIds,
      ...reduce(blob),
    }));
  });
  const step = ROW_STEPS[id];
  if (!step) return rows;
  const [reduced, index] = await Promise.all([rows, fetchUnitIndex(headers)]);
  return step(reduced, index);
}

export function fetchUnitIndex(headers: Record<string, string>): Promise<UnitIndex> {
  return cached("units", async () => {
    const [countries, states, districts] = await Promise.all(
      [0, 1, 2].map((level) =>
        graphqlFetch<{ locations: GqlUnitId[] }>(UNIT_IDS_QUERY, { level }, headers).then((d) => d.locations),
      ),
    );
    const countryIds = new Set(countries!.map((c) => c.id));
    const countryOf = new Map<string, string>();
    const countsByCountry = new Map<string, UnitCounts>();
    for (const id of countryIds) {
      countryOf.set(id, id);
      countsByCountry.set(id, { 1: 0, 2: 0 });
    }
    for (const [level, units] of [[1, states!], [2, districts!]] as const) {
      for (const unit of units) {
        const countryId = unit.ancestorIds.find((a) => countryIds.has(a));
        if (!countryId) continue;
        countryOf.set(unit.id, countryId);
        countsByCountry.get(countryId)![level]++;
      }
    }
    return { countsByCountry, countryOf };
  });
}
