"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ActionIcon, Combobox, TextInput, Tooltip, UnstyledButton, useCombobox } from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { IconMapPinFilled, IconSearch, IconX } from "@tabler/icons-react";
import { useLocale, useTranslations } from "next-intl";
import { useQueryState } from "nuqs";
import { Marker, useMap } from "react-map-gl/mapbox";
// eslint-disable-next-line import/no-restricted-paths -- map search shares geocode-lookup.ts with the old map by design
import { fetchGeocodeHits, parseCoordinateQuery, zoomForPlaceTypes, type GeocodeHit } from "~/lib/map/geocode-lookup";
import { reportHandledError } from "~/lib/report-handled-error";
import { boundsCamera, FIT_DURATION_MS } from "../camera";
import dropdownClasses from "../dropdown/panel-dropdown.module.css";
import { panelDropdownProps } from "../dropdown/panel-dropdown";
import type { MapOffset } from "../hooks/use-map-offset";
import classes from "./search.module.css";

const MIN_QUERY_LENGTH = 2;
const DEBOUNCE_MS = 300;
const RESULT_LIMIT = 5;
const MAX_FIT_ZOOM = 14;
const TOOLTIP_EVENTS = { hover: true, focus: true, touch: false };

type Results = { term: string; status: "ready" | "error"; hits: GeocodeHit[] };

export type MapSearchProps = {
  offset: MapOffset;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  onResultsShown?: () => void;
};

function isAbortError(error: unknown) {
  return typeof error === "object" && error !== null && "name" in error && error.name === "AbortError";
}

function parentChain(hit: GeocodeHit): string | null {
  if (!hit.name || hit.label === hit.name) return null;
  const prefix = `${hit.name}, `;
  return hit.label.startsWith(prefix) ? hit.label.slice(prefix.length) : hit.label;
}

export function MapSearch({ offset, expanded, onExpandedChange, onResultsShown }: MapSearchProps) {
  const t = useTranslations("mapV2.search");
  const locale = useLocale();
  const { current: map } = useMap();
  const [value, setValue] = useState("");
  const [term, setTerm] = useState("");
  const [debouncedTerm] = useDebouncedValue(term, DEBOUNCE_MS);
  const [results, setResults] = useState<Results | null>(null);
  const [listRequested, setListRequested] = useState(false);
  const [chosen, setChosen] = useState<GeocodeHit | null>(null);
  const focusOnMount = useRef<"input" | "button" | null>(null);

  const listOpen = expanded && listRequested && results !== null && term.trim().length >= MIN_QUERY_LENGTH;
  const combobox = useCombobox({ opened: listOpen, onOpenedChange: setListRequested });
  const { resetSelectedOption } = combobox;

  useEffect(() => {
    resetSelectedOption();
  }, [results, listOpen, resetSelectedOption]);

  const wasOpen = useRef(false);
  useEffect(() => {
    if (listOpen && !wasOpen.current) onResultsShown?.();
    wasOpen.current = listOpen;
  }, [listOpen, onResultsShown]);

  useEffect(() => {
    const query = debouncedTerm.trim();
    if (query.length < MIN_QUERY_LENGTH) {
      setResults(null);
      return;
    }
    const coordinate = parseCoordinateQuery(query);
    if (coordinate) {
      setResults({ term: debouncedTerm, status: "ready", hits: [coordinate] });
      return;
    }
    const controller = new AbortController();
    const center = map?.getCenter();
    fetchGeocodeHits(query, process.env.NEXT_PUBLIC_MAPBOX_TOKEN ?? "", {
      limit: RESULT_LIMIT,
      language: locale,
      signal: controller.signal,
      ...(center ? { proximity: [center.lng, center.lat] } : {}),
    }).then(
      (hits) => {
        if (!controller.signal.aborted) setResults({ term: debouncedTerm, status: "ready", hits });
      },
      (error: unknown) => {
        if (controller.signal.aborted || isAbortError(error)) return;
        reportHandledError(error, { feature: "map-v2-search", stage: "geocode" });
        setResults({ term: debouncedTerm, status: "error", hits: [] });
      },
    );
    return () => controller.abort();
  }, [debouncedTerm, locale, map]);

  const reset = useCallback(() => {
    setValue("");
    setTerm("");
    setResults(null);
    setListRequested(false);
    setChosen(null);
  }, []);

  const clear = useCallback(
    (returnFocus: boolean) => {
      reset();
      focusOnMount.current = returnFocus ? "button" : null;
      onExpandedChange(false);
    },
    [reset, onExpandedChange],
  );

  const open = () => {
    reset();
    focusOnMount.current = "input";
    onExpandedChange(true);
  };

  const [place] = useQueryState("place");
  const lastPlace = useRef(place);
  useEffect(() => {
    if (lastPlace.current === place) return;
    lastPlace.current = place;
    clear(false);
  }, [place, clear]);

  const focusInput = useCallback((node: HTMLInputElement | null) => {
    if (node && focusOnMount.current === "input") {
      focusOnMount.current = null;
      node.focus();
    }
  }, []);

  const focusButton = useCallback((node: HTMLButtonElement | null) => {
    if (node && focusOnMount.current === "button") {
      focusOnMount.current = null;
      node.focus();
    }
  }, []);

  const choose = (hit: GeocodeHit) => {
    setChosen(hit);
    setValue(hit.name ?? hit.label);
    setListRequested(false);
    if (!map) return;
    const camera = hit.bbox && boundsCamera(map, hit.bbox, offset, { maxZoom: MAX_FIT_ZOOM });
    if (camera) {
      map.flyTo({ ...camera, padding: offset, duration: FIT_DURATION_MS });
      return;
    }
    map.flyTo({ center: hit.center, zoom: zoomForPlaceTypes(hit.placeTypes), duration: FIT_DURATION_MS });
  };

  if (!expanded) {
    return (
      <Tooltip label={t("open")} position="left" events={TOOLTIP_EVENTS}>
        <UnstyledButton
          ref={focusButton}
          aria-label={t("open")}
          aria-expanded={false}
          className={classes.button}
          onClick={open}
        >
          <IconSearch size={14} color="var(--color-text-primary)" aria-hidden />
        </UnstyledButton>
      </Tooltip>
    );
  }

  const hits = results?.hits ?? [];
  const pickable = results?.term === term && results.status === "ready" ? hits : [];

  return (
    <>
      <Combobox
        store={combobox}
        onOptionSubmit={(id) => {
          const hit = pickable.find((h) => h.id === id);
          if (hit) choose(hit);
        }}
        {...panelDropdownProps}
        position="top-end"
        keepMounted={false}
      >
        <Combobox.Target>
          <TextInput
            ref={focusInput}
            aria-label={t("open")}
            placeholder={t("placeholder")}
            value={value}
            onChange={(event) => {
              setValue(event.currentTarget.value);
              setTerm(event.currentTarget.value);
              setListRequested(true);
            }}
            onClick={() => {
              if (results?.term === term) setListRequested(true);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape" && !combobox.dropdownOpened) {
                clear(true);
                return;
              }
              const first = pickable[0];
              if (event.key === "Enter" && combobox.dropdownOpened && combobox.getSelectedOptionIndex() === -1 && first) {
                event.preventDefault();
                choose(first);
              }
            }}
            leftSection={<IconSearch size={16} color="var(--color-text-secondary)" aria-hidden />}
            leftSectionWidth={32}
            rightSection={
              <ActionIcon variant="transparent" size={24} aria-label={t("clear")} onClick={() => clear(true)}>
                <IconX size={16} color="var(--color-text-secondary)" aria-hidden />
              </ActionIcon>
            }
            rightSectionWidth={32}
            rightSectionPointerEvents="all"
            classNames={{ root: classes.bar, input: classes.input }}
          />
        </Combobox.Target>
        <Combobox.Dropdown className={dropdownClasses.dropdown}>
          <Combobox.Options className={dropdownClasses.options}>
            {results?.status === "error" && (
              <Combobox.Empty className={dropdownClasses.empty}>{t("error")}</Combobox.Empty>
            )}
            {results?.status === "ready" && hits.length === 0 && (
              <Combobox.Empty className={dropdownClasses.empty}>{t("noResults")}</Combobox.Empty>
            )}
            {hits.map((hit) => {
              const parents = parentChain(hit);
              return (
                <Combobox.Option key={hit.id} value={hit.id} className={dropdownClasses.option}>
                  <span className={classes.row}>
                    <span>{hit.name ?? hit.label}</span>
                    {parents && <span className={classes.parents}>{parents}</span>}
                  </span>
                </Combobox.Option>
              );
            })}
          </Combobox.Options>
        </Combobox.Dropdown>
      </Combobox>
      {chosen && (
        <Marker longitude={chosen.center[0]} latitude={chosen.center[1]} anchor="bottom" style={{ pointerEvents: "none" }}>
          <IconMapPinFilled size={32} aria-hidden className={classes.pin} />
        </Marker>
      )}
    </>
  );
}
