import { load, save } from "./storage";
import { resolveTheme, type Palette, type ThemeMode } from "./theme-core";

const systemDark = matchMedia("(prefers-color-scheme: dark)");
const initial = resolveTheme(
  load<unknown>("palette", null),
  load<unknown>("theme", null),
  systemDark.matches,
);

export const theme = $state({
  palette: initial.palette,
  mode: initial.mode,
  /** Counts the system's light/dark switches, for redrawing what is painted with theme colors */
  systemChanges: 0,
});

function apply() {
  const { palette, resolved } = resolveTheme(
    theme.palette,
    theme.mode,
    systemDark.matches,
  );
  document.documentElement.setAttribute("data-palette", palette);
  document.documentElement.setAttribute("data-mode", resolved);
}

export function setPalette(palette: Palette) {
  theme.palette = palette;
  save("palette", palette);
  apply();
}

export function setMode(mode: ThemeMode) {
  theme.mode = mode;
  save("theme", mode);
  apply();
}

/** Reads the theme colors again on every change of the theme */
export const watchTheme = () => {
  void theme.palette;
  void theme.mode;
  void theme.systemChanges;
};

apply();
systemDark.addEventListener("change", () => {
  apply();
  theme.systemChanges++;
});
