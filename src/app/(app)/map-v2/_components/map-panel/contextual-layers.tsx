"use client";

import { useId, useState } from "react";
import { Switch, UnstyledButton, VisuallyHidden } from "@mantine/core";
import { IconChevronsDown } from "@tabler/icons-react";
import { useTranslations } from "next-intl";
import { useContextualLayer } from "~/containers/map/hooks/use-contextual-layer";
import {
  CONTEXTUAL_LAYER_IDS,
  CONTEXTUAL_LAYERS,
  isPointLayerId,
  type ContextualGroup,
  type ContextualLayerId,
} from "~/lib/contextual-layers";
import crisisClasses from "./crisis-layer.module.css";
import classes from "./contextual-layers.module.css";

const GROUP_ORDER: ContextualGroup[] = ["food-security-poverty", "displacement", "operational", "facilities"];

type UsedGroup = (typeof CONTEXTUAL_LAYERS)[ContextualLayerId]["group"];

const GROUPS = GROUP_ORDER.filter((group): group is UsedGroup =>
  CONTEXTUAL_LAYER_IDS.some((id) => CONTEXTUAL_LAYERS[id].group === group),
).map((group) => ({ group, ids: CONTEXTUAL_LAYER_IDS.filter((id) => CONTEXTUAL_LAYERS[id].group === group) }));

export function ContextualLayers() {
  const t = useTranslations("mapV2.panel.contextualLayers");
  const { layer, pointLayers, setLayer, setPointLayer } = useContextualLayer();
  const activeCount = (layer ? 1 : 0) + pointLayers.size;
  const [open, setOpen] = useState(() => activeCount > 0);
  const bodyId = useId();

  return (
    <section className={crisisClasses.root} aria-labelledby={`${bodyId}-title`}>
      <div className={crisisClasses.header}>
        <h2 id={`${bodyId}-title`} className={crisisClasses.title}>
          {t("title")}
        </h2>
        {activeCount > 0 && (
          <span className={crisisClasses.badge}>
            <span aria-hidden>{activeCount}</span>
            <VisuallyHidden>{t("activeCount", { count: activeCount })}</VisuallyHidden>
          </span>
        )}
        <UnstyledButton
          className={crisisClasses.chevron}
          data-open={open || undefined}
          aria-expanded={open}
          aria-controls={bodyId}
          aria-label={open ? t("collapse") : t("expand")}
          onClick={() => setOpen((value) => !value)}
        >
          <IconChevronsDown size={20} />
        </UnstyledButton>
      </div>
      <div id={bodyId} hidden={!open} className={classes.body}>
        {GROUPS.map(({ group, ids }) => (
          <div key={group} className={classes.group} role="group" aria-labelledby={`${bodyId}-${group}`}>
            <h3 id={`${bodyId}-${group}`} className={classes.groupTitle}>
              {t(`groups.${group}`)}
            </h3>
            {ids.map((id) => (
              <ContextualRow
                key={id}
                id={id}
                checked={isPointLayerId(id) ? pointLayers.has(id) : layer === id}
                onChange={(checked) => {
                  if (isPointLayerId(id)) setPointLayer(id, checked);
                  else setLayer(checked ? id : null);
                }}
              />
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}

function ContextualRow({
  id,
  checked,
  onChange,
}: {
  id: ContextualLayerId;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const t = useTranslations("mapV2");
  const name = t(`layers.${id}.title`);
  const descriptionId = useId();

  return (
    <div className={classes.layer}>
      <div className={crisisClasses.row}>
        <span className={crisisClasses.rowLabel}>{name}</span>
        <Switch
          size="xs"
          checked={checked}
          onChange={(event) => onChange(event.currentTarget.checked)}
          aria-label={t("panel.contextualLayers.show", { name })}
          aria-describedby={descriptionId}
          classNames={{ track: crisisClasses.switchTrack }}
        />
      </div>
      <p id={descriptionId} className={classes.description}>
        {t(`layers.${id}.description`)}
      </p>
    </div>
  );
}
