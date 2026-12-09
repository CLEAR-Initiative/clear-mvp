import { z } from "zod";
import { CONTEXTUAL_LAYER_IDS } from "~/lib/contextual-layers";
import { cookieHeaders } from "~/server/api/graphql";
import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";
import { fetchReduced, fetchUnitIndex } from "~/server/api/contextual/fetch";
import { EMPTY_VALUES, valuesForPlace, type ContextualValues } from "~/server/api/contextual/values";

const placeInput = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("global") }),
  z.object({ kind: z.literal("country"), id: z.string() }),
  z.object({ kind: z.literal("state"), id: z.string() }),
]);

export const contextualRouter = createTRPCRouter({
  values: protectedProcedure
    .input(z.object({ id: z.enum(CONTEXTUAL_LAYER_IDS), place: placeInput }))
    .query(async ({ ctx, input }): Promise<ContextualValues> => {
      if (input.place.kind === "global") return EMPTY_VALUES;
      const headers = cookieHeaders(ctx);
      const [rows, index] = await Promise.all([fetchReduced(input.id, headers), fetchUnitIndex(headers)]);
      return valuesForPlace(rows, index, input.place);
    }),
});
