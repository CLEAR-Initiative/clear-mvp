import { agentRouter } from "~/server/api/routers/agent";
import { alertsRouter } from "~/server/api/routers/alerts";
import { analysisRouter } from "~/server/api/routers/analysis";
import { commentsRouter } from "~/server/api/routers/comments";
import { contextualRouter } from "~/server/api/routers/contextual";
import { feedbackRouter } from "~/server/api/routers/feedback";
import { featureFlagsRouter } from "~/server/api/routers/featureFlags";
import { authRouter } from "~/server/api/routers/auth";
import { briefsRouter } from "~/server/api/routers/briefs";
import { groundRouter } from "~/server/api/routers/ground";
import { eventsRouter } from "~/server/api/routers/events";
import { hapiRouter } from "~/server/api/routers/hapi";
import { informRouter } from "~/server/api/routers/inform";
import { pipelineRouter } from "~/server/api/routers/pipeline";
import { signalsRouter } from "~/server/api/routers/signals";
import { situationAnalysisRouter } from "~/server/api/routers/situationAnalysis";
import { crisesRouter } from "~/server/api/routers/crises";
import { teamsRouter } from "~/server/api/routers/teams";
import { locationsRouter } from "~/server/api/routers/locations";
import { locationChallengeRouter } from "~/server/api/routers/locationChallenge";
import { placeNamesRouter } from "~/server/api/routers/placeNames";
import { metricsRouter } from "~/server/api/routers/metrics";
import { adminActivityRouter } from "~/server/api/routers/adminActivity";
import { invitationsRouter } from "~/server/api/routers/invitations";
import { subscriptionsRouter } from "~/server/api/routers/subscriptions";
import { tasksRouter } from "~/server/api/routers/tasks";
import { notificationsRouter } from "~/server/api/routers/notifications";
import { whatsNewRouter } from "~/server/api/routers/whatsNew";
import { createCallerFactory, createTRPCRouter } from "~/server/api/trpc";

export const appRouter = createTRPCRouter({
  agent: agentRouter,
  alerts: alertsRouter,
  analysis: analysisRouter,
  auth: authRouter,
  briefs: briefsRouter,
  comments: commentsRouter,
  contextual: contextualRouter,
  feedback: feedbackRouter,
  events: eventsRouter,
  ground: groundRouter,
  hapi: hapiRouter,
  inform: informRouter,
  invitations: invitationsRouter,
  locations: locationsRouter,
  locationChallenge: locationChallengeRouter,
  placeNames: placeNamesRouter,
  metrics: metricsRouter,
  adminActivity: adminActivityRouter,
  pipeline: pipelineRouter,
  signals: signalsRouter,
  situationAnalysis: situationAnalysisRouter,
  crises: crisesRouter,
  teams: teamsRouter,
  whatsNew: whatsNewRouter,
  featureFlags: featureFlagsRouter,
  subscriptions: subscriptionsRouter,
  tasks: tasksRouter,
  notifications: notificationsRouter,
});

export type AppRouter = typeof appRouter;

export const createCaller = createCallerFactory(appRouter);
