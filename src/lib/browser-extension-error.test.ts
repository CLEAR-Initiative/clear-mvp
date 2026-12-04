import type { ErrorEvent } from "@sentry/nextjs";
import { describe, expect, it } from "vitest";
import { isBrowserExtensionError } from "./browser-extension-error";

function withFrames(...filenames: string[]): ErrorEvent {
  return {
    type: undefined,
    exception: {
      values: [{ type: "Error", value: "boom", stacktrace: { frames: filenames.map((filename) => ({ filename })) } }],
    },
  };
}

describe("isBrowserExtensionError", () => {
  it("drops a rejected object whose serialized stack names an extension", () => {
    // Shape of dev GlitchTip issue 4210 (29 Nov 2026).
    const event: ErrorEvent = {
      type: undefined,
      exception: {
        values: [{ type: "UnhandledRejection", value: "Object captured as promise rejection with keys: code, message, stack" }],
      },
      extra: {
        __serialized__: {
          code: 4900,
          message: "The provider is disconnected from all chains.",
          stack:
            "Error: The provider is disconnected from all chains.\n    at s (chrome-extension://acmacodkjbdgmoleebolmdjonilkdbch/background.js:2162:62089)",
        },
      },
    };
    expect(isBrowserExtensionError(event)).toBe(true);
  });

  it("keeps a rejected object with no stack", () => {
    const event: ErrorEvent = {
      type: undefined,
      exception: { values: [{ type: "UnhandledRejection", value: "Object captured as promise rejection with keys: code, message" }] },
      extra: { __serialized__: { code: 4900, message: "The provider is disconnected from all chains." } },
    };
    expect(isBrowserExtensionError(event)).toBe(false);
  });

  it("drops an error whose frames are all extension code", () => {
    expect(isBrowserExtensionError(withFrames("chrome-extension://abc/content.js", "moz-extension://def/inject.js"))).toBe(true);
    expect(isBrowserExtensionError(withFrames("safari-web-extension://ghi/script.js"))).toBe(true);
  });

  it("keeps an error with any frame from our own code", () => {
    expect(
      isBrowserExtensionError(
        withFrames("chrome-extension://abc/content.js", "https://dev.clearinitiative.io/_next/static/chunks/app.js"),
      ),
    ).toBe(false);
  });

  it("keeps an app frame whose path merely contains an extension URL", () => {
    expect(
      isBrowserExtensionError(withFrames("https://app.clearinitiative.io/debug/chrome-extension://abc/content.js")),
    ).toBe(false);
  });

  it("keeps an error with a frame that has no URL", () => {
    expect(isBrowserExtensionError(withFrames("chrome-extension://abc/content.js", ""))).toBe(false);
    expect(isBrowserExtensionError(withFrames("chrome-extension://abc/content.js", "   "))).toBe(false);
  });

  it("keeps an ordinary app error", () => {
    expect(isBrowserExtensionError(withFrames("https://app.clearinitiative.io/_next/static/chunks/main.js"))).toBe(false);
    expect(isBrowserExtensionError({ type: undefined, message: "plain message" })).toBe(false);
  });
});
