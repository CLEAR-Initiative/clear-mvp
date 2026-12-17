import { useMemo } from "react";
import { useIsDark } from "~/hooks/use-is-dark";

const HEX_WITH_ALPHA = /^#([0-9a-f]{4}|[0-9a-f]{8})$/i;

// Mapbox GL cannot parse #rgba or #rrggbbaa, which the production CSS minifier emits.
export function toMapboxColor(value: string): string {
  if (!HEX_WITH_ALPHA.test(value)) return value;
  const hex = value.slice(1);
  const pairs = hex.length === 4 ? [...hex].map((c) => c + c) : (hex.match(/../g) ?? []);
  const [r, g, b, a] = pairs.map((pair) => parseInt(pair, 16));
  return `rgba(${r}, ${g}, ${b}, ${Number((a / 255).toFixed(3))})`;
}

export function useThemeColors<K extends string>(tokens: Record<K, string>): Record<K, string> {
  const isDark = useIsDark();

  return useMemo(() => {
    const style = getComputedStyle(document.documentElement);
    const entries = Object.entries<string>(tokens).map(([key, token]) => [
      key,
      toMapboxColor(style.getPropertyValue(token).trim()),
    ]);
    return Object.fromEntries(entries) as Record<K, string>;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the CSS custom properties change with the theme attribute, which React cannot see.
  }, [tokens, isDark]);
}
