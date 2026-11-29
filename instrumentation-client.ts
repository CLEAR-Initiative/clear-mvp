// Sentry init for the browser (client components, browser-side bundle).
// Next.js 15.4+ auto-loads this file on the client; older patterns used
// sentry.client.config.ts in the same role.
//
// IMPORTANT: NEXT_PUBLIC_SENTRY_DSN is inlined into the client bundle at
// BUILD time. Runtime env_file doesn't reach client code — the DSN must be
// passed via `docker build --build-arg NEXT_PUBLIC_SENTRY_DSN=...` (handled
// in the CI workflow + clear-mvp/Dockerfile).

import * as Sentry from "@sentry/nextjs";
import { isBrowserExtensionError } from "~/lib/browser-extension-error";

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  environment: process.env.NEXT_PUBLIC_SENTRY_ENV ?? "development",
  // Which deploy this is (clear-mvp@MAJOR.MINOR.PATCH), inlined at build time.
  // GlitchTip then shows the release an error first appeared in.
  release: process.env.NEXT_PUBLIC_SENTRY_RELEASE || undefined,
  tracesSampleRate: 0.2,

  // Send envelopes through our own origin (src/app/api/monitoring/route.ts).
  // Ad blockers and work proxies drop requests to the GlitchTip host, and
  // those are the users whose map fails to load.
  tunnel: "/api/monitoring",

  // Errors thrown by browser extensions (wallets, ad blockers) are not ours
  // and nobody here can fix them. See src/lib/browser-extension-error.ts.
  beforeSend: (event) => (isBrowserExtensionError(event) ? null : event),

  // Capture browser session replays at low rate for hard-to-reproduce bugs.
  // 0 means off entirely; uncomment if you want it.
  // replaysSessionSampleRate: 0,
  // replaysOnErrorSampleRate: 0,

  // The public DSN is inlined at build time. A project that rejects browser
  // envelopes answers every page load with 403. Server and edge reporting
  // stay on SENTRY_DSN. The browser client starts only when this is "on".
  enabled:
    !!process.env.NEXT_PUBLIC_SENTRY_DSN && process.env.NEXT_PUBLIC_SENTRY_CLIENT === "on",
});

// Capture errors from React's error boundary chain on the client side.
export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
