// The theme choice: which color palette and which light/dark mode. The inline script in index.html repeats this logic.
export type Palette = "periwinkle" | "coral" | "cobalt";
export const PALETTES: Palette[] = ["periwinkle", "coral", "cobalt"];
export const PALETTE_NAMES: Record<Palette, string> = {
  periwinkle: "Periwinkle",
  coral: "Coral",
  cobalt: "Cobalt",
};

export type ThemeMode = "auto" | "light" | "dark";
export const MODES: ThemeMode[] = ["auto", "light", "dark"];

export function resolveTheme(
  storedPalette: unknown,
  storedMode: unknown,
  systemDark: boolean,
): { palette: Palette; mode: ThemeMode; resolved: "light" | "dark" } {
  const palette = PALETTES.includes(storedPalette as Palette)
    ? (storedPalette as Palette)
    : "periwinkle";
  const mode = MODES.includes(storedMode as ThemeMode)
    ? (storedMode as ThemeMode)
    : "auto";
  const resolved = mode === "auto" ? (systemDark ? "dark" : "light") : mode;
  return { palette, mode, resolved };
}
