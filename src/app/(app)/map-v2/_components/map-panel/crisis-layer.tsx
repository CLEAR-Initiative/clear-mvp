"use client";

import { useId, useRef, useState } from "react";
import { Select, Switch, UnstyledButton, VisuallyHidden } from "@mantine/core";
import { IconBulb, IconChevronDown, IconChevronsDown, IconX } from "@tabler/icons-react";
import { useTranslations } from "next-intl";
import {
  categoryState,
  crisisTypeKey,
  filterPills,
  hasCrisisTypes,
  parseCrisisTypeKey,
  removeCategory,
  sentenceCase,
  toggleCategory,
} from "~/containers/map/filters/model";
import { useDetectionLevel } from "~/containers/map/hooks/use-detection-level";
import { useMapFilters } from "~/containers/map/hooks/use-map-filters";
import { DETECTION_LAYER_IDS } from "~/containers/map/layers/detection-layers";
import { isDetectionKind, type DetectionKind } from "~/containers/map/selection";
import classes from "./crisis-layer.module.css";
import { FilterSelect, type FilterOption } from "./filter-select";

const LEVEL_ORDER: DetectionKind[] = ["alert", "event", "signal"];

export function CrisisLayer({
  onLevelChange,
  onFilterChange,
}: {
  onLevelChange: () => void;
  onFilterChange: () => void;
}) {
  const t = useTranslations("mapV2");
  const { level, setLevel } = useDetectionLevel();
  const lastLevel = useRef<DetectionKind>(level ?? "alert");
  const inputRef = useRef<HTMLInputElement>(null);
  if (level) lastLevel.current = level;
  const [open, setOpen] = useState(true);
  const bodyId = useId();
  const activeCount = level ? 1 : 0;
  const { status, hierarchy, filters, setCrisisTypes } = useMapFilters();
  const noteId = `${bodyId}-note`;
  const filtersOff = level === "signal";
  const filtersDisabled = (level !== "event" && level !== "alert") || status !== "ready";

  const picked = filters.crisisTypes;
  const categories = hierarchy.filter((l1) => l1.groups.length > 0);
  const options: FilterOption[] = categories.flatMap((l1) => [
    { value: l1.name, label: sentenceCase(l1.name), state: categoryState(l1, picked), indent: false },
    ...(hasCrisisTypes(l1)
      ? l1.groups.map((g): FilterOption => {
          const value = crisisTypeKey(l1.name, g.name);
          return { value, label: sentenceCase(g.name), state: picked.includes(value) ? "all" : "none", indent: true };
        })
      : []),
  ]);
  const isKey = (value: string) => parseCrisisTypeKey(value) !== null;
  const withoutKey = (value: string) => picked.filter((key) => key !== value);
  const changeFilters = (next: string[]) => {
    setCrisisTypes(next);
    onFilterChange();
  };
  const toggle = (value: string) => {
    if (isKey(value)) {
      changeFilters(picked.includes(value) ? withoutKey(value) : [...picked, value]);
      return;
    }
    const category = hierarchy.find((l1) => l1.name === value);
    if (category) changeFilters(toggleCategory(picked, category));
  };
  const remove = (value: string) => changeFilters(isKey(value) ? withoutKey(value) : removeCategory(picked, value));
  const valuePills = filterPills(picked, hierarchy).map((pill) => ({
    key: pill.value,
    label: sentenceCase(pill.name),
    removeLabel: t("panel.crisisLayer.removeFilter", { name: sentenceCase(pill.name) }),
    onRemove: () => remove(pill.value),
  }));
  const pills =
    valuePills.length >= 3
      ? [
          {
            key: "collapsed",
            label: t("panel.crisisLayer.selectedCount", { count: valuePills.length }),
            removeLabel: t("panel.crisisLayer.clearCrisisTypes"),
            onRemove: () => changeFilters([]),
          },
        ]
      : valuePills;

  const changeLevel = (kind: DetectionKind | null) => {
    setLevel(kind);
    onLevelChange();
  };

  return (
    <section className={classes.root} aria-labelledby={`${bodyId}-title`}>
      <div className={classes.header}>
        <h2 id={`${bodyId}-title`} className={classes.title}>
          {t("panel.crisisLayer.title")}
        </h2>
        {activeCount > 0 && (
          <span className={classes.badge}>
            <span aria-hidden>{activeCount}</span>
            <VisuallyHidden>{t("panel.crisisLayer.activeCount", { count: activeCount })}</VisuallyHidden>
          </span>
        )}
        <UnstyledButton
          className={classes.chevron}
          data-open={open || undefined}
          aria-expanded={open}
          aria-controls={bodyId}
          aria-label={open ? t("panel.crisisLayer.collapse") : t("panel.crisisLayer.expand")}
          onClick={() => setOpen((value) => !value)}
        >
          <IconChevronsDown size={20} />
        </UnstyledButton>
      </div>
      <div id={bodyId} hidden={!open} className={classes.body}>
        <div className={classes.row}>
          <span className={classes.rowLabel}>{t("panel.crisisLayer.disasters")}</span>
          <Switch
            size="xs"
            checked={level !== null}
            onChange={(event) => changeLevel(event.currentTarget.checked ? lastLevel.current : null)}
            aria-label={t("panel.crisisLayer.showDisasters")}
            classNames={{ track: classes.switchTrack }}
          />
        </div>
        <Select
          ref={inputRef}
          value={level}
          onChange={(value) => changeLevel(isDetectionKind(value) ? value : null)}
          data={LEVEL_ORDER.map((kind) => ({ value: kind, label: t(`layers.${DETECTION_LAYER_IDS[kind]}.title`) }))}
          placeholder={t("panel.crisisLayer.placeholder")}
          aria-label={t("panel.crisisLayer.placeholder")}
          allowDeselect={false}
          withCheckIcon
          leftSection={<IconBulb size={20} stroke={1.5} />}
          rightSection={
            level ? (
              <UnstyledButton
                className={classes.clear}
                aria-label={t("panel.crisisLayer.clear")}
                onClick={() => {
                  changeLevel(null);
                  inputRef.current?.focus();
                }}
              >
                <IconX size={16} />
              </UnstyledButton>
            ) : (
              <IconChevronDown size={16} />
            )
          }
          rightSectionPointerEvents={level ? "all" : "none"}
          comboboxProps={{ offset: 4 }}
          classNames={{
            root: level ? classes.selected : undefined,
            input: classes.selectInput,
            section: classes.selectSection,
            dropdown: classes.dropdown,
            option: classes.option,
          }}
        />
        <FilterSelect
          label={t("panel.crisisLayer.crisisTypeLabel")}
          placeholder={t("panel.crisisLayer.allCrisisTypes")}
          emptyLabel={t("panel.crisisLayer.noOptions")}
          selectedLabel={t("panel.crisisLayer.optionSelected")}
          partlySelectedLabel={t("panel.crisisLayer.optionPartlySelected")}
          options={options}
          pills={pills}
          onToggle={toggle}
          disabled={filtersDisabled}
          describedBy={filtersOff ? noteId : undefined}
        />
        {filtersOff && (
          <p id={noteId} className={classes.note}>
            {t("panel.crisisLayer.signalsNote")}
          </p>
        )}
      </div>
    </section>
  );
}
