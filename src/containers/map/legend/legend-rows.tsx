"use client";

import { useState } from "react";
import {
  DragDropContext,
  Draggable,
  Droppable,
  type DragStart,
  type DraggableProvided,
  type DropResult,
} from "@hello-pangea/dnd";
import { UnstyledButton } from "@mantine/core";
import { IconGripVertical, IconX } from "@tabler/icons-react";
import { useTranslations } from "next-intl";
import { useActiveLayers } from "../hooks/use-active-layers";
import { BAND_ORDER, bandOf, moveWithinBand, type Band } from "../layer-manager/order";
import { LAYERS, type LayerId } from "../layers/registry";
import { LayerControls } from "./layer-controls";
import classes from "./legend.module.css";

type DragBounds = { minY: number; maxY: number };

function measureDragBounds(draggableId: string): DragBounds | null {
  const item = document.querySelector(`[data-rfd-draggable-id="${CSS.escape(draggableId)}"]`);
  const scrollBox = item?.parentElement?.parentElement;
  if (!item || !scrollBox) return null;
  const itemRect = item.getBoundingClientRect();
  const boxRect = scrollBox.getBoundingClientRect();
  const minY = boxRect.top - itemRect.top;
  return { minY, maxY: Math.max(minY, boxRect.bottom - itemRect.bottom) };
}

function keepInsideLegend(style: DraggableProvided["draggableProps"]["style"], bounds: DragBounds | null) {
  const offset = style?.transform?.match(/^translate\((-?[\d.]+)px, (-?[\d.]+)px\)$/);
  if (!bounds || !offset) return style;
  const y = Math.min(Math.max(Number(offset[2]), bounds.minY), bounds.maxY);
  return { ...style, transform: `translate(0px, ${y}px)` };
}

export function LegendRows({ onRemoved }: { onRemoved: () => void }) {
  const t = useTranslations("mapV2");
  const [activeLayers, { setLayers, updateLayer }] = useActiveLayers();
  const [dragBounds, setDragBounds] = useState<DragBounds | null>(null);

  const removeLayer = (id: LayerId) => {
    void setLayers((layers) => layers.filter((layer) => layer.id !== id));
    onRemoved();
  };

  const onBeforeDragStart = ({ draggableId }: DragStart) => setDragBounds(measureDragBounds(draggableId));

  const onDragEnd = ({ source, destination }: DropResult) => {
    setDragBounds(null);
    if (!destination || destination.droppableId !== source.droppableId) return;
    const band = source.droppableId as Band;
    void setLayers((current) => moveWithinBand(current, band, source.index, destination.index));
  };

  const bands = BAND_ORDER.map((band) => ({ band, rows: activeLayers.filter((layer) => bandOf(layer.id) === band) }))
    .filter(({ rows }) => rows.length > 0);

  return (
    <DragDropContext onBeforeDragStart={onBeforeDragStart} onDragEnd={onDragEnd}>
      {bands.map(({ band, rows }) => (
        <Droppable key={band} droppableId={band}>
          {(drop) => (
            <div ref={drop.innerRef} {...drop.droppableProps} className={classes.band}>
              {rows.map((layer, index) => {
                const { id } = layer;
                const { Legend: LayerLegend } = LAYERS[id];
                const title = t(`layers.${id}.title`);
                const reorderable = rows.length > 1 && band !== "point";
                return (
                  <Draggable key={id} draggableId={id} index={index} isDragDisabled={!reorderable}>
                    {(drag, snapshot) => (
                      <div
                        ref={drag.innerRef}
                        {...drag.draggableProps}
                        style={
                          snapshot.isDragging && !snapshot.isDropAnimating
                            ? keepInsideLegend(drag.draggableProps.style, dragBounds)
                            : drag.draggableProps.style
                        }
                        className={classes.layer}
                      >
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
