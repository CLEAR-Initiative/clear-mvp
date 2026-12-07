import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { canonicalQueryFromSearch } from "~/containers/map/saved-views/query";
import { savedViewsKey } from "~/containers/map/saved-views/storage";
import type { SavedView } from "~/containers/map/saved-views/model";

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const tree = [{ id: "sd", name: "Sudan", states: [{ id: "sd-kh", name: "Khartoum", districts: [] }] }];
let me: { data?: { user: { id: string } } } = { data: { user: { id: "u1" } } };

vi.mock("~/trpc/react", () => ({
  api: {
    auth: { me: { useQuery: () => me } },
    locations: {
      tree: { useQuery: () => ({ data: tree, isPending: false, isError: false, error: null }) },
    },
  },
}));

vi.mock("~/providers/working-country-provider", () => ({
  useWorkingCountry: () => ({
    countries: [{ id: "sd", name: "Sudan" }],
    countryId: "sd",
    countryName: "Sudan",
    hasCountryScope: true,
    scopeReady: true,
  }),
}));

const { SavedViewsMenu } = await import("./saved-views-menu");

const sudanQuery = canonicalQueryFromSearch(new URLSearchParams(""), "sd");

function seed(...views: Partial<SavedView>[]) {
  const full = views.map((view, i) => ({
    id: `v${i}`,
    name: `View ${i}`,
    query: "place=global",
    createdAt: `2026-12-0${i + 1}T10:00:00.000Z`,
    updatedAt: `2026-12-0${i + 1}T10:00:00.000Z`,
    ...view,
  }));
  localStorage.setItem(savedViewsKey("u1"), JSON.stringify({ version: 1, views: full }));
}

function renderMenu(searchParams: Record<string, string> = {}) {
  render(
    <MantineProvider env="test">
      <NuqsTestingAdapter searchParams={searchParams}>
        <SavedViewsMenu />
      </NuqsTestingAdapter>
    </MantineProvider>,
  );
}

const openMenu = () => fireEvent.click(screen.getByRole("button", { name: "button" }));
const row = (name: string) => screen.getByText(name).closest("[data-saved-view-row]") as HTMLElement;

beforeEach(() => {
  me = { data: { user: { id: "u1" } } };
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  push.mockReset();
});

describe("SavedViewsMenu", () => {
  it("checks the view that matches the current map and fills the button", () => {
    seed({ name: "Here", query: sudanQuery }, { name: "Elsewhere" });
    renderMenu();

    expect(screen.getByRole("button", { name: "button" }).dataset.saved).toBe("true");
    openMenu();
    expect(row("Here").dataset.checked).toBe("true");
    expect(row("Elsewhere").dataset.checked).toBeUndefined();
  });

  it("keeps the view checked and Save disabled after a small pan", () => {
    seed({ name: "Here", query: canonicalQueryFromSearch(new URLSearchParams("center=30,15&zoom=6"), "sd") });
    renderMenu({ center: "30.05,15.02", zoom: "6.2" });
    openMenu();

    expect(row("Here").dataset.checked).toBe("true");
    expect(screen.getByRole("button", { name: /saveCurrent/ }).hasAttribute("disabled")).toBe(true);
  });

  it("disables Save current view when the map is already saved", () => {
    seed({ name: "Here", query: sudanQuery });
    renderMenu();
    openMenu();

    expect(screen.getByRole("button", { name: /saveCurrent/ }).hasAttribute("disabled")).toBe(true);
  });

  it("saves with the place name as default", async () => {
    seed({ name: "Older" });
    renderMenu();
    openMenu();

    fireEvent.click(screen.getByRole("button", { name: /saveCurrent/ }));
    const input = screen.getByRole("textbox", { name: "nameLabel" });
    expect((input as HTMLInputElement).value).toBe("Sudan");
    fireEvent.keyDown(input, { key: "Enter" });

    const names = await screen.findAllByText(/Sudan|Older/);
    expect(names.map((el) => el.textContent)).toEqual(["Sudan", "Older"]);
    expect(row("Sudan").dataset.checked).toBe("true");
  });

  it("cancels a rename on Escape and keeps the list open", () => {
    seed({ name: "Old" });
    renderMenu();
    openMenu();

    fireEvent.click(within(row("Old")).getByRole("button", { name: "rename" }));
    const input = screen.getByRole("textbox", { name: "nameLabel" });
    fireEvent.change(input, { target: { value: "New" } });
    fireEvent.keyDown(input, { key: "Escape" });

    expect(screen.getByText("Old")).toBeTruthy();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByRole("button", { name: /saveCurrent/ })).toBeTruthy();
  });

  it("asks for a confirm before deleting", () => {
    seed({ name: "Doomed" });
    renderMenu();
    openMenu();

    fireEvent.click(within(row("Doomed")).getByRole("button", { name: "delete" }));
    expect(screen.getByText("confirmDelete")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "delete" }));
    expect(screen.queryByText("confirmDelete")).toBeNull();
    expect(screen.getByText("empty")).toBeTruthy();
  });

  it("opens a view by navigating to its query", () => {
    seed({ name: "Kassala floods", query: "place=sd-ks&zoom=6" });
    renderMenu();
    openMenu();

    fireEvent.click(screen.getByRole("button", { name: "Kassala floods" }));

    expect(push).toHaveBeenCalledWith("/map-v2?place=sd-ks&zoom=6");
  });

  it("moves focus into the list when opened and back to the button on Escape", async () => {
    seed({ name: "Somewhere" });
    renderMenu();
    const trigger = screen.getByRole("button", { name: "button" });
    trigger.focus();
    openMenu();

    await waitFor(() => expect(screen.getByRole("dialog").contains(document.activeElement)).toBe(true));
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });

    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it("disables the button while the user is loading", () => {
    me = {};
    renderMenu();

    expect(screen.getByRole("button", { name: "button" }).hasAttribute("disabled")).toBe(true);
  });
});
