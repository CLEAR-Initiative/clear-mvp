/**
 * POST /api/feedback — saves in-app feedback to the Notion feedback database.
 *
 * Middleware skips `/api/*`, so this handler checks the session itself: only a
 * signed-in user can spend the Notion token, and the User column is the
 * session's email, never a value from the request body.
 */

import { NextResponse } from "next/server";
import { z } from "zod";
import { readCapped } from "~/lib/sentry-tunnel";
import { getSessionUser } from "~/server/session";

const NOTION_TOKEN = process.env.NOTION_TOKEN;
const NOTION_FEEDBACK_DB_ID = process.env.NOTION_FEEDBACK_DB_ID;

// Far above a real report (10,000-char message, 50 console lines of up to
// 5,000 chars). The body is read in chunks and dropped past this cap.
const MAX_BODY_BYTES = 1_000_000;

const FeedbackPayload = z.object({
  type: z.enum(["Bug", "Feature Request", "General"]),
  message: z.string().trim().min(1).max(10_000),
  pageUrl: z.string().url().max(2_000),
  // Console lines are optional context: clip a long line (a serialized object)
  // instead of rejecting the whole report. The client keeps at most 50 lines.
  consoleLogs: z
    .array(z.string().transform((line) => line.slice(0, 5_000)))
    .max(500)
    .optional(),
});

export async function POST(req: Request): Promise<Response> {
  const cookie = req.headers.get("cookie");
  const session = await getSessionUser(cookie);
  if (session.status === "unavailable") {
    return NextResponse.json({ error: "Auth service unavailable." }, { status: 503 });
  }
  if (session.status === "unauthenticated") {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  if (!NOTION_TOKEN || !NOTION_FEEDBACK_DB_ID) {
    return NextResponse.json({ error: "Notion not configured" }, { status: 503 });
  }

  const bytes = await readCapped(req, MAX_BODY_BYTES);
  if (bytes === null) {
    return NextResponse.json({ error: "Feedback too large." }, { status: 413 });
  }
  let raw: unknown;
  try {
    raw = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const parsed = FeedbackPayload.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid feedback." }, { status: 400 });
  }
  const body = parsed.data;
  const userLabel = session.user.email ?? `user ${session.user.id}`;

  const children = body.consoleLogs !== undefined
    ? (() => {
        const CHUNK = 1900;
        const text = body.consoleLogs.join("\n");
        const chunks: string[] = [];
        for (let i = 0; i < text.length && i < 20000; i += CHUNK) {
          chunks.push(text.slice(i, i + CHUNK));
        }
        return [
          {
            object: "block",
            type: "heading_3",
            heading_3: { rich_text: [{ text: { content: "Console Errors / Warnings" } }] },
          },
          chunks.length > 0
            ? {
                object: "block",
                type: "code",
                code: {
                  language: "plain text",
                  rich_text: chunks.map((c) => ({ text: { content: c } })),
                },
              }
            : {
                object: "block",
                type: "paragraph",
                paragraph: { rich_text: [{ text: { content: "No errors captured." } }] },
              },
        ];
      })()
    : undefined;

  const notionBody = {
    parent: { database_id: NOTION_FEEDBACK_DB_ID },
    properties: {
      Title: {
        title: [{ text: { content: body.message.slice(0, 50) } }],
      },
      Type: { select: { name: body.type } },
      Message: { rich_text: [{ text: { content: body.message.slice(0, 2000) } }] },
      Date: { date: { start: new Date().toISOString() } },
      User: { rich_text: [{ text: { content: userLabel } }] },
      Page: { url: body.pageUrl },
    },
    ...(children && { children }),
  };

  const res = await fetch("https://api.notion.com/v1/pages", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${NOTION_TOKEN}`,
      "Content-Type": "application/json",
      "Notion-Version": "2022-06-28",
    },
    body: JSON.stringify(notionBody),
  });

  if (!res.ok) {
    const err = await res.text();
    console.error("[feedback] Notion error:", err);
    return NextResponse.json({ error: "Failed to save feedback" }, { status: 502 });
  }

  return NextResponse.json({ ok: true });
}
