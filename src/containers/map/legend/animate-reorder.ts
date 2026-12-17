const running = new WeakMap<Element, Animation>();

export function animateReorder(container: Element | null, reorder: () => void) {
  if (!container || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    reorder();
    return;
  }

  const before = new Map(Array.from(container.children, (row) => [row, row.getBoundingClientRect().top]));
  reorder();

  for (const row of container.children) {
    const from = before.get(row);
    if (from === undefined) continue;
    running.get(row)?.cancel();
    const delta = from - row.getBoundingClientRect().top;
    if (delta === 0) continue;
    running.set(
      row,
      row.animate([{ transform: `translateY(${delta}px)` }, { transform: "none" }], { duration: 250, easing: "ease" }),
    );
  }
}
