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
const EXTENSION_SCHEMES =
  "(?:chrome-extension|moz-extension|safari-extension|safari-web-extension|ms-browser-extension):\\/\\/";

/** A frame URL that is extension code. Anchored, so an app path that merely contains one doesn't match. */
const EXTENSION_FRAME_URL = new RegExp(`^${EXTENSION_SCHEMES}`, "i");

/** An extension URL anywhere in a stack string, where it follows the error message. */
const EXTENSION_URL_IN_TEXT = new RegExp(`\\b${EXTENSION_SCHEMES}`, "i");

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
 * frame is also on the stack. So is an event with a frame that has no URL:
 * we can't tell where it came from, so we keep the error.
 */
export function isBrowserExtensionError(event: ErrorEvent): boolean {
  const frames = framesOf(event);
  if (frames.length > 0) {
    return frames.every((frame) => {
      const url = (frame.filename ?? frame.abs_path ?? "").trim();
      return url.length > 0 && EXTENSION_FRAME_URL.test(url);
    });
  }

  const serialized = event.extra?.__serialized__;
  if (serialized && typeof serialized === "object") {
    const { stack } = serialized as { stack?: unknown };
    if (typeof stack === "string" && EXTENSION_URL_IN_TEXT.test(stack)) return true;
  }
  return false;
}
