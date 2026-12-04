import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { useQueryState } from "nuqs";
import { useState, type ReactNode } from "react";
import type { MapOffset } from "../hooks/use-map-offset";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => "en",
}));

const mapStub = {
  getCenter: () => ({ lng: 30, lat: 15, toArray: () => [30, 15] }),
  cameraForBounds: vi.fn(() => ({ center: [32, 15], zoom: 6 })),
  flyTo: vi.fn(),
};

vi.mock("react-map-gl/mapbox", () => ({
  useMap: () => ({ current: mapStub }),
  Marker: ({ children }: { children: ReactNode }) => <div data-testid="search-pin">{children}</div>,
}));

const reportHandledError = vi.fn();
vi.mock("~/lib/report-handled-error", () => ({
  reportHandledError: (...args: unknown[]) => reportHandledError(...args),
}));

const { MapSearch } = await import("./search");

// jsdom has no scrollIntoView, and the open Combobox dropdown calls it.
Element.prototype.scrollIntoView = () => undefined;

const NO_OFFSET: MapOffset = { top: 0, right: 0, bottom: 0, left: 0 };

type Feature = {
  id: string;
  text: string;
  place_name: string;
  center: [number, number];
  place_type: string[];
  bbox?: [number, number, number, number];
};

function feature(text: string, placeName: string, extra: Partial<Feature> = {}): Feature {
  return { id: `place.${text}`, text, place_name: placeName, center: [32, 15], place_type: ["place"], ...extra };
}

function response(features: Feature[]) {
  return { ok: true, json: async () => ({ features }) } as unknown as Response;
}

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("NEXT_PUBLIC_MAPBOX_TOKEN", "test-token");
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  fetchMock.mockReset();
});

function Harness({ offset }: { offset: MapOffset }) {
  const [expanded, setExpanded] = useState(false);
  const [, setPlace] = useQueryState("place");
  return (
    <>
      <MapSearch offset={offset} expanded={expanded} onExpandedChange={setExpanded} />
      <button type="button" onClick={() => void setPlace("sd")}>
        set place
      </button>
    </>
  );
}

function renderSearch(offset: MapOffset = NO_OFFSET) {
  render(
    <MantineProvider>
      <NuqsTestingAdapter>
        <Harness offset={offset} />
      </NuqsTestingAdapter>
    </MantineProvider>,
  );
}

const flush = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

async function openAndType(query: string) {
  if (!screen.queryByRole("textbox", { name: "open" })) {
    fireEvent.click(screen.getByRole("button", { name: "open" }));
  }
  fireEvent.change(screen.getByRole("textbox", { name: "open" }), { target: { value: query } });
  await flush(300);
  await flush(300);
}

// jsdom measures every element at 0×0, so Mantine's hideDetached sets the open dropdown to display:none.
const listbox = () => screen.queryByRole("listbox", { hidden: true });
const option = (name?: RegExp) => screen.getByRole("option", { name, hidden: true });
const queryOption = (name: RegExp) => screen.queryByRole("option", { name, hidden: true });

const input = () => screen.getByRole("textbox", { name: "open" }) as HTMLInputElement;
const pressKey = async (key: string) => {
  fireEvent.keyDown(input(), { key, code: key });
  await flush(300);
};

async function chooseKassala() {
  fetchMock.mockResolvedValueOnce(response([feature("Kassala", "Kassala, Kassala, Sudan")]));
  await openAndType("kassala");
  fireEvent.click(option(/Kassala/));
  await flush(300);
}

describe("MapSearch", () => {
  it("flies to typed coordinates without calling Mapbox and drops the pin", async () => {
    renderSearch();

    await openAndType("15.5, 32.5");
    await pressKey("Enter");

    expect(fetchMock).not.toHaveBeenCalled();
    expect(mapStub.flyTo).toHaveBeenCalledWith(expect.objectContaining({ center: [32.5, 15.5] }));
    expect(screen.getByTestId("search-pin")).toBeInTheDocument();
    expect(input().value).toBe("15.50000, 32.50000");
    expect(listbox()).not.toBeInTheDocument();
  });

  it("fits a bbox result capped at zoom 14 and padded by the offset", async () => {
    fetchMock.mockResolvedValueOnce(
      response([feature("Kassala", "Kassala, Kassala, Sudan", { bbox: [31, 14, 33, 16] })]),
    );
    renderSearch({ top: 0, right: 0, bottom: 0, left: 400 });

    await openAndType("kassala");
    fireEvent.click(option(/Kassala/));

    expect(mapStub.cameraForBounds).toHaveBeenCalledWith([31, 14, 33, 16], {
      padding: { top: 24, right: 24, bottom: 24, left: 424 },
      maxZoom: 14,
    });
    expect(mapStub.flyTo).toHaveBeenCalledWith(expect.objectContaining({ center: [32, 15], zoom: 6 }));
  });

  it("shows name and parent chain on two lines", async () => {
    fetchMock.mockResolvedValueOnce(response([feature("Kassala", "Kassala, Kassala, Sudan")]));
    renderSearch();

    await openAndType("kassala");

    expect(option()).toHaveTextContent("Kassala");
    expect(option()).toHaveTextContent("Kassala, Sudan");
  });

  it("does not query below two characters", async () => {
    renderSearch();

    await openAndType("k");

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("keeps the latest query's results when an older response arrives late", async () => {
    let resolveFirst: (value: Response) => void = () => undefined;
    let resolveSecond: (value: Response) => void = () => undefined;
    fetchMock
      .mockReturnValueOnce(new Promise<Response>((resolve) => (resolveFirst = resolve)))
      .mockReturnValueOnce(new Promise<Response>((resolve) => (resolveSecond = resolve)));
    renderSearch();

    await openAndType("kas");
    await openAndType("kassala");
    resolveSecond(response([feature("Kassala", "Kassala, Sudan")]));
    await flush(300);
    resolveFirst(response([feature("Kasungu", "Kasungu, Malawi")]));
    await flush(300);

    expect(option(/Kassala/)).toBeInTheDocument();
    expect(queryOption(/Kasungu/)).not.toBeInTheDocument();
  });

  it("an outside click closes the list but keeps the chosen place and pin", async () => {
    renderSearch();
    await chooseKassala();

    fetchMock.mockResolvedValueOnce(response([feature("Kassala", "Kassala, Kassala, Sudan")]));
    await openAndType("kassal");
    expect(listbox()).toBeInTheDocument();
    fireEvent.mouseDown(document.body);
    await flush(300);

    expect(listbox()).not.toBeInTheDocument();
    expect(screen.getByTestId("search-pin")).toBeInTheDocument();
    expect(input().value).not.toBe("");
  });

  it("× clears the place and the pin and collapses to the button", async () => {
    renderSearch();
    await chooseKassala();

    fireEvent.click(screen.getByRole("button", { name: "clear" }));
    await flush(300);

    expect(screen.queryByTestId("search-pin")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "open" })).toBeInTheDocument();
  });

  it("Escape closes the list first, then clears", async () => {
    fetchMock.mockResolvedValueOnce(response([feature("Kassala", "Kassala, Kassala, Sudan")]));
    renderSearch();
    await openAndType("kassala");
    expect(listbox()).toBeInTheDocument();

    await pressKey("Escape");
    expect(listbox()).not.toBeInTheDocument();
    expect(input()).toBeInTheDocument();

    await pressKey("Escape");
    expect(screen.queryByRole("textbox", { name: "open" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "open" })).toHaveFocus();
  });

  it("a ?place change clears the search", async () => {
    renderSearch();
    await chooseKassala();

    fireEvent.click(screen.getByRole("button", { name: "set place" }));
    await flush(300);

    expect(screen.queryByTestId("search-pin")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "open" })).toBeInTheDocument();
  });

  it("shows the error and reports it when Mapbox fails, but not on abort", async () => {
    fetchMock.mockRejectedValueOnce(new Error("boom"));
    renderSearch();

    await openAndType("kassala");

    expect(screen.getByText("error")).toBeInTheDocument();
    expect(reportHandledError).toHaveBeenCalledTimes(1);
    expect(reportHandledError).toHaveBeenCalledWith(expect.any(Error), {
      feature: "map-v2-search",
      stage: "geocode",
    });

    fetchMock.mockRejectedValueOnce(new DOMException("", "AbortError"));
    await openAndType("khartoum");

    expect(reportHandledError).toHaveBeenCalledTimes(1);
  });

  it("Enter picks the first row when none is highlighted", async () => {
    fetchMock.mockResolvedValueOnce(
      response([
        feature("Kassala", "Kassala, Sudan", { center: [36.4, 15.45] }),
        feature("Kasungu", "Kasungu, Malawi", { center: [33.48, -13.03] }),
      ]),
    );
    renderSearch();

    await openAndType("kas");
    await pressKey("Enter");

    expect(mapStub.flyTo).toHaveBeenCalledTimes(1);
    expect(mapStub.flyTo).toHaveBeenCalledWith(expect.objectContaining({ center: [36.4, 15.45] }));
  });
  it("keeps the shown list while the next request is pending", async () => {
    fetchMock
      .mockResolvedValueOnce(response([feature("Kassala", "Kassala, Sudan")]))
      .mockReturnValueOnce(new Promise<Response>(() => undefined));
    renderSearch();

    await openAndType("kas");
    fireEvent.change(input(), { target: { value: "kassa" } });
    expect(option(/Kassala/)).toBeInTheDocument();
    await flush(300);

    expect(option(/Kassala/)).toBeInTheDocument();
  });

  it("Enter while the request is pending does nothing", async () => {
    fetchMock
      .mockResolvedValueOnce(response([feature("Kassala", "Kassala, Sudan", { bbox: [31, 14, 33, 16] })]))
      .mockReturnValueOnce(new Promise<Response>(() => undefined));
    renderSearch();

    await openAndType("kas");
    await openAndType("kassala");
    await pressKey("Enter");

    expect(mapStub.flyTo).not.toHaveBeenCalled();
    expect(mapStub.cameraForBounds).not.toHaveBeenCalled();
    expect(screen.queryByTestId("search-pin")).not.toBeInTheDocument();
  });

  it("clicking the input after an outside click shows the results again", async () => {
    fetchMock.mockResolvedValueOnce(response([feature("Kassala", "Kassala, Sudan")]));
    renderSearch();
    await openAndType("kassala");

    fireEvent.mouseDown(document.body);
    await flush(300);
    expect(listbox()).not.toBeInTheDocument();
    fireEvent.click(input());
    await flush(300);

    expect(option(/Kassala/)).toBeInTheDocument();
  });

  it("flies to the point when the bbox gives no camera", async () => {
    mapStub.cameraForBounds.mockReturnValueOnce(undefined as unknown as { center: number[]; zoom: number });
    fetchMock.mockResolvedValueOnce(
      response([feature("Kassala", "Kassala, Sudan", { bbox: [31, 14, 33, 16], center: [36.4, 15.45] })]),
    );
    renderSearch();

    await openAndType("kassala");
    fireEvent.click(option(/Kassala/));

    expect(mapStub.flyTo).toHaveBeenCalledWith(expect.objectContaining({ center: [36.4, 15.45], zoom: 10 }));
    expect(screen.getByTestId("search-pin")).toBeInTheDocument();
  });
});
