import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";

/**
 * The "Was this helpful?" section. "Helpful" sends feedback in one click, so
 * the thanks line must offer an Undo that deletes that feedback. "Issues"
 * opens a modal and sends nothing until the user presses Send.
 */

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

const add = vi.fn(async (_input: unknown) => ({ id: "fb-1" }));
const remove = vi.fn(async (_input: unknown) => undefined);
vi.mock("~/trpc/react", () => ({
  api: {
    feedback: {
      add: { useMutation: () => ({ mutateAsync: add, isPending: false }) },
      delete: { useMutation: () => ({ mutateAsync: remove, isPending: false }) },
    },
  },
}));

const { FeedbackSection } = await import("./feedback-section");

function renderSection() {
  return render(
    <MantineProvider>
      <FeedbackSection entityId="evt-1" entityType="event" />
    </MantineProvider>,
  );
}

afterEach(() => {
  cleanup();
  add.mockClear();
  remove.mockClear();
});

describe("FeedbackSection", () => {
  it("sends Helpful in one click and shows the thanks line with an Undo", async () => {
    renderSection();
    fireEvent.click(screen.getByText("helpful"));

    await screen.findByText("thanksInline");
    expect(add).toHaveBeenCalledWith({ entityId: "evt-1", entityType: "event", rating: 5 });
    expect(screen.getByText("undo")).toBeTruthy();
  });

  it("Undo deletes the feedback and shows both buttons again", async () => {
    renderSection();
    fireEvent.click(screen.getByText("helpful"));
    fireEvent.click(await screen.findByText("undo"));

    await waitFor(() => expect(screen.queryByText("thanksInline")).toBeNull());
    expect(remove).toHaveBeenCalledWith({ id: "fb-1" });
    expect(screen.getByText("helpful")).toBeTruthy();
    expect(screen.getByText("issues")).toBeTruthy();
  });

  it("keeps the thanks line when the delete fails", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    remove.mockRejectedValueOnce(new Error("boom"));
    renderSection();
    fireEvent.click(screen.getByText("helpful"));
    fireEvent.click(await screen.findByText("undo"));

    await waitFor(() => expect(remove).toHaveBeenCalled());
    expect(screen.getByText("thanksInline")).toBeTruthy();
    error.mockRestore();
  });

  it("does not offer Undo for feedback given on another entity", async () => {
    const view = renderSection();
    fireEvent.click(screen.getByText("helpful"));
    await screen.findByText("undo");

    view.rerender(
      <MantineProvider>
        <FeedbackSection entityId="evt-2" entityType="event" />
      </MantineProvider>,
    );

    expect(screen.queryByText("undo")).toBeNull();
    expect(screen.queryByText("thanksInline")).toBeNull();
    expect(screen.getByText("helpful")).toBeTruthy();
    expect(remove).not.toHaveBeenCalled();
  });

  it("opening and closing the Issues modal sends nothing", async () => {
    renderSection();
    fireEvent.click(screen.getByText("issues"));
    fireEvent.click(await screen.findByText("cancel"));

    expect(add).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });
});
