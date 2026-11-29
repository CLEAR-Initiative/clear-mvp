/**
 * Browser extensions inject scripts into our pages. When one of them throws,
 * the browser Sentry client reports it as our error. Example from dev on
 * 29 Nov 2026: a crypto-wallet extension rejected a promise with
 * "The provider is disconnected from all chains." on /inbox, and GlitchTip
 * opened a clear-mvp issue and alerted the team.
 *
 * We can't fix extension code, so the client drops these events before they
 * are sent (`beforeSend` in instrumentation-client.ts).
 */

import type { ErrorEvent } from "@sentry/nextjs";

/** URL schemes that only extension code runs from. */
const EXTENSION_URL =
  /\b(?:chrome-extension|moz-extension|safari-extension|safari-web-extension|ms-browser-extension):\/\//i;

type StackFrame = { filename?: string; abs_path?: string };

function framesOf(event: ErrorEvent): StackFrame[] {
  const values = event.exception?.values ?? [];
  return values.flatMap((value) => value.stacktrace?.frames ?? []);
}

/**
 * True when the event's error came from a browser extension.
 *
 * Two shapes reach us:
 * - A thrown Error: its stack frames have extension URLs.
 * - A rejected plain object (`{ code, message, stack }`): Sentry has no frames
 *   and stores the object under `extra.__serialized__`. Its `stack` string
 *   names the extension URL.
 *
 * An event with any frame from our own code is kept, even if an extension
 * frame is also on the stack.
 */
export function isBrowserExtensionError(event: ErrorEvent): boolean {
  const frames = framesOf(event);
  if (frames.length > 0) {
    const urls = frames
      .map((frame) => frame.filename ?? frame.abs_path)
      .filter((url): url is string => typeof url === "string" && url.length > 0);
    return urls.length > 0 && urls.every((url) => EXTENSION_URL.test(url));
  }

  const serialized = event.extra?.__serialized__;
  if (serialized && typeof serialized === "object") {
    const { stack } = serialized as { stack?: unknown };
    if (typeof stack === "string" && EXTENSION_URL.test(stack)) return true;
  }
  return false;
}
