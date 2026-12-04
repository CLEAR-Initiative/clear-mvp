import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";
import { SANITY_APP_DATASET, SANITY_PROJECT_ID, SANITY_READ_TOKEN } from "~/server/env";
import { fetchCycleUpdates } from "~/server/whats-new/cycle-updates";

export const whatsNewRouter = createTRPCRouter({
  /** Published Cycle updates, newest first. Every signed-in user sees all of them (D-0308). */
  list: protectedProcedure.query(() =>
    fetchCycleUpdates({
      projectId: SANITY_PROJECT_ID,
      dataset: SANITY_APP_DATASET,
      token: SANITY_READ_TOKEN,
    }),
  ),
});
