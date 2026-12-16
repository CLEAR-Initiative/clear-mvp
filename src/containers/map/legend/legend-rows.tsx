"use client";

import { DragDropContext, Draggable, Droppable, type DropResult } from "@hello-pangea/dnd";
import { UnstyledButton } from "@mantine/core";
import { IconGripVertical, IconX } from "@tabler/icons-react";
import { useTranslations } from "next-intl";
import { useActiveLayers } from "../hooks/use-active-layers";
import { BAND_ORDER, bandOf, moveWithinBand, type Band } from "../layer-manager/order";
import { LAYERS, type LayerId } from "../layers/registry";
import { LayerControls } from "./layer-controls";
import classes from "./legend.module.css";

export function LegendRows({ onRemoved }: { onRemoved: () => void }) {
  const t = useTranslations("mapV2");
  const [activeLayers, { setLayers, updateLayer }] = useActiveLayers();

  const removeLayer = (id: LayerId) => {
    void setLayers((layers) => layers.filter((layer) => layer.id !== id));
    onRemoved();
  };

  const onDragEnd = ({ source, destination }: DropResult) => {
    if (!destination || destination.droppableId !== source.droppableId) return;
    const band = source.droppableId as Band;
    void setLayers((current) => moveWithinBand(current, band, source.index, destination.index));
  };

  const bands = BAND_ORDER.map((band) => ({ band, rows: activeLayers.filter((layer) => bandOf(layer.id) === band) }))
    .filter(({ rows }) => rows.length > 0);

  return (
    <DragDropContext onDragEnd={onDragEnd}>
      {bands.map(({ band, rows }) => (
        <Droppable key={band} droppableId={band}>
          {(drop) => (
            <div ref={drop.innerRef} {...drop.droppableProps} className={classes.band}>
              {rows.map((layer, index) => {
                const { id } = layer;
                const { Legend: LayerLegend } = LAYERS[id];
                const title = t(`layers.${id}.title`);
                const reorderable = rows.length > 1;
                return (
                  <Draggable key={id} draggableId={id} index={index} isDragDisabled={!reorderable}>
                    {(drag) => (
                      <div ref={drag.innerRef} {...drag.draggableProps} className={classes.layer}>
                        <div className={classes.header}>
                          {reorderable && (
                            <div
                              {...drag.dragHandleProps}
                              aria-label={t("controls.reorderLayer", { layer: title })}
                              className={classes.handle}
                            >
                              <IconGripVertical size={16} />
                            </div>
                          )}
                          <h2 className={classes.title}>{title}</h2>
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
                    )}
                  </Draggable>
                );
              })}
              {drop.placeholder}
            </div>
          )}
        </Droppable>
      ))}
    </DragDropContext>
  );
}
