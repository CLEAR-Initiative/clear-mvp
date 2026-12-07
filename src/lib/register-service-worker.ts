import { reportHandledError } from "~/lib/report-handled-error";

/**
 * The part of workbox-window's `Workbox` we use. next-pwa builds one in its
 * injected entry and leaves it on `window.workbox`.
 */
export interface ServiceWorkerRegistrar {
  register(): Promise<unknown>;
}

/**
 * Registration failures that come from the browser or the page, not from us.
 *
 * - `SecurityError` "The document is in an invalid state": Chromium refuses
 *   registration from a document that cannot use service workers. In GlitchTip
 *   every one came from a headless link scanner opening an invite or alert
 *   email link (timezone UTC, no breadcrumbs, a Firefox or iOS user agent
 *   reporting a Chromium-only message). Private windows and blocked site
 *   data fail the same way.
 * - `InvalidStateError` / `AbortError`: the page was unloaded or navigated
 *   away while registration was in flight.
 * - A network failure fetching `sw.js` ("An unknown error occurred when
 *   fetching the script"): the connection dropped, or the page went away.
 *   The service worker is a cache. Without it the app still works online.
 *   Safari and iOS in-app browsers (WKWebView, e.g. a link opened from a mail
 *   or chat app) say "Script <url> load failed" (dev clear-mvp issue 4150,
 *   2 Dec 2026). WebKit uses that wording for a failed load of any kind, so a
 *   404 for `sw.js` in Safari is dropped too; Chromium still reports it.
 * - A `TypeError` reading `waiting` off an undefined registration: workbox
 *   reads `registration.waiting` straight after
 *   `navigator.serviceWorker.register()`. A browser always resolves that with a
 *   registration or rejects; only browser automation that blocks service
 *   workers (Playwright's `serviceWorkers: "block"`) resolves `undefined`. In
 *   GlitchTip every one came from a crawler (dev clear-mvp issue 4150,
 *   "Reflectionbot", breadcrumb "Service Worker registration blocked by
 *   Playwright").
 *
 * A bad HTTP status for `sw.js` (404 after a deploy) or a script that throws
 * while installing is ours, so it is not listed here.
 */
export function isBenignRegistrationError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if (["SecurityError", "InvalidStateError", "AbortError"].includes(error.name)) {
    return true;
  }
  if (error.name === "TypeError") {
    return (
      /unknown error occurred when fetching the script|network error|NetworkError|^Load failed$|^Script \S+ load failed$/i.test(
        error.message,
      ) || isBlockedRegistration(error.message)
    );
  }
  return false;
}

/**
 * workbox read `waiting` off the `undefined` that a blocked `register()`
 * returned. Chromium, Firefox and Safari word it differently.
 */
function isBlockedRegistration(message: string): boolean {
  return /\(reading 'waiting'\)|can't access property "waiting"|evaluating '[\w$.]*\.waiting'/.test(
    message,
  );
}

/**
 * Register the PWA service worker and handle a failure.
 *
 * next-pwa's own auto-register calls `window.workbox.register()` without a
 * `catch`, so every failure became an unhandled rejection in Sentry. We turn
 * that off (`register: false` in next.config.js) and call it here instead.
 */
export async function registerServiceWorker(
  workbox: ServiceWorkerRegistrar | undefined,
  report: typeof reportHandledError = reportHandledError,
): Promise<void> {
  if (!workbox) return;
  try {
    await workbox.register();
  } catch (error) {
    if (isBenignRegistrationError(error)) {
      console.warn("[pwa] service worker not registered:", error);
      return;
    }
    report(error, { feature: "pwa", stage: "register" });
  }
}
