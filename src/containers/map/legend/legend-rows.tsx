"use client";

import { useState, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import { Tooltip, UnstyledButton, VisuallyHidden } from "@mantine/core";
import { IconArrowDown, IconArrowUp, IconX } from "@tabler/icons-react";
import { useTranslations } from "next-intl";
import { useActiveLayers } from "../hooks/use-active-layers";
import { BAND_ORDER, bandOf, moveWithinBand, type Band } from "../layer-manager/order";
import { LAYERS, type LayerId } from "../layers/registry";
import { animateReorder } from "./animate-reorder";
import { LayerControls } from "./layer-controls";
import classes from "./legend.module.css";

type Move = { band: Band; layer: string; from: number; to: number; total: number };

export function LegendRows({ onRemoved }: { onRemoved: () => void }) {
  const t = useTranslations("mapV2");
  const [activeLayers, { setLayers, updateLayer }] = useActiveLayers();
  const [announcement, setAnnouncement] = useState("");

  const removeLayer = (id: LayerId) => {
    void setLayers((layers) => layers.filter((layer) => layer.id !== id));
    onRemoved();
  };

  const moveLayer = (event: MouseEvent<HTMLButtonElement>, { band, layer, from, to, total }: Move) => {
    const pressed = event.currentTarget;
    animateReorder(pressed.closest(`.${classes.band}`), () =>
      flushSync(() => {
        void setLayers((current) => moveWithinBand(current, band, from, to));
        setAnnouncement(t("controls.layerMoved", { layer, position: to + 1, total }));
      }),
    );
    const target = pressed.disabled ? pressed.parentElement?.querySelector<HTMLButtonElement>("button:enabled") : pressed;
    target?.focus();
  };

  const bands = BAND_ORDER.map((band) => ({ band, rows: activeLayers.filter((layer) => bandOf(layer.id) === band) }))
    .filter(({ rows }) => rows.length > 0);

  return (
    <>
      {bands.map(({ band, rows }) => (
        <div key={band} className={classes.band}>
          {rows.map((layer, index) => {
            const { id } = layer;
            const { Legend: LayerLegend } = LAYERS[id];
            const title = t(`layers.${id}.title`);
            const reorderable = rows.length > 1 && band !== "point";
            const moveUpLabel = t("controls.moveLayerUp", { layer: title });
            const moveDownLabel = t("controls.moveLayerDown", { layer: title });
            return (
              <div key={id} className={classes.layer}>
                <div className={classes.header}>
                  <h2 className={classes.title}>{title}</h2>
                  <div className={classes.move}>
                    {reorderable && (
                      <>
                        <Tooltip label={moveUpLabel} position="top">
                          <UnstyledButton
                            aria-label={moveUpLabel}
                            className={classes.icon}
                            disabled={index === 0}
                            onClick={(event) => moveLayer(event, { band, layer: title, from: index, to: index - 1, total: rows.length })}
                          >
                            <IconArrowUp size={16} />
                          </UnstyledButton>
                        </Tooltip>
                        <Tooltip label={moveDownLabel} position="top">
                          <UnstyledButton
                            aria-label={moveDownLabel}
                            className={classes.icon}
                            disabled={index === rows.length - 1}
                            onClick={(event) => moveLayer(event, { band, layer: title, from: index, to: index + 1, total: rows.length })}
                          >
                            <IconArrowDown size={16} />
                          </UnstyledButton>
                        </Tooltip>
                      </>
                    )}
                  </div>
                  <LayerControls layer={layer} onChange={(patch) => updateLayer(id, patch)} />
                  <span className={classes.divider} aria-hidden />
                  <UnstyledButton
                    aria-label={t("controls.removeLayer", { layer: title })}
                    className={classes.icon}
                    onClick={() => removeLayer(id)}
                  >
                    <IconX size={16} />
                  </UnstyledButton>
                </div>
                <LayerLegend
                  id={id}
                  settings={layer.settings}
                  onSettingsChange={(settings) => updateLayer(id, { settings })}
                />
              </div>
            );
          })}
        </div>
      ))}
      <VisuallyHidden aria-live="polite">{announcement}</VisuallyHidden>
    </>
  );
}
