import type { ContextualLayerId } from "~/lib/contextual-layers";
import { CLASS_TOKENS, type ClassKey } from "./config";
import classes from "./swatch.module.css";

export function Swatch({ layer, cls }: { layer: ContextualLayerId; cls: ClassKey }) {
  return (
    <span
      aria-hidden="true"
      data-class={cls}
      className={cls === "zero" ? classes.zero : classes.swatch}
      style={{ background: `var(${CLASS_TOKENS[layer][cls]})` }}
    />
  );
}
