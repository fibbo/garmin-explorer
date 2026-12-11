<!-- The theme and light/dark mode picker that opens from the header. -->
<script lang="ts">
  import { onMount } from "svelte";
  import { MODES, PALETTE_NAMES, PALETTES, type Palette } from "./theme-core";
  import { setMode, setPalette, theme } from "./theme.svelte";

  let { anchor, onClose }: { anchor: HTMLElement; onClose: () => void } =
    $props();

  const SWATCHES = ["run", "bike", "swim", "hike", "strength"];
  const MODE_NAMES = { auto: "Auto", light: "Light", dark: "Dark" };

  let menu: HTMLDivElement;
  const radios: HTMLButtonElement[] = [];

  onMount(() => radios[PALETTES.indexOf(theme.palette)]?.focus());

  function onKeydown(e: KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    }
  }

  function onPointerdown(e: PointerEvent) {
    const target = e.target as Node;
    if (!menu.contains(target) && !anchor.contains(target)) onClose();
  }

  function onRadioKeydown(e: KeyboardEvent, i: number) {
    const step =
      e.key === "ArrowDown" || e.key === "ArrowRight"
        ? 1
        : e.key === "ArrowUp" || e.key === "ArrowLeft"
          ? -1
          : 0;
    if (!step) return;
    e.preventDefault();
    const next = (i + step + PALETTES.length) % PALETTES.length;
    choose(PALETTES[next]);
    radios[next].focus();
  }

  function choose(palette: Palette) {
    setPalette(palette);
  }
</script>

<svelte:window onpointerdown={onPointerdown} />

<div
  class="theme-menu card"
  role="dialog"
  aria-label="Theme and mode"
  tabindex="-1"
  bind:this={menu}
  onkeydown={onKeydown}
>
  <div class="label" id="theme-label">Theme</div>
  <div class="palettes" role="radiogroup" aria-labelledby="theme-label">
    {#each PALETTES as palette, i (palette)}
      <button
        class="palette"
        role="radio"
        aria-checked={theme.palette === palette}
        tabindex={theme.palette === palette ? 0 : -1}
        bind:this={radios[i]}
        onclick={() => choose(palette)}
        onkeydown={(e) => onRadioKeydown(e, i)}
      >
        <span class="radio"></span>
        <span class="name">{PALETTE_NAMES[palette]}</span>
        <span class="swatches" data-palette={palette}>
          {#each SWATCHES as sport (sport)}
            <i style:--c="var(--sport-{sport})"></i>
          {/each}
        </span>
      </button>
    {/each}
  </div>
  <div class="seg" role="group" aria-label="Mode">
    {#each MODES as mode (mode)}
      <button aria-pressed={theme.mode === mode} onclick={() => setMode(mode)}
        >{MODE_NAMES[mode]}</button
      >
    {/each}
  </div>
</div>

<style>
  .theme-menu {
    position: absolute;
    top: calc(100% + 6px);
    right: 0;
    z-index: 1100;
    width: 264px;
    padding: 6px;
    box-shadow: 0 8px 24px #0000002e;
  }
  .label {
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--muted);
    font-weight: 600;
    padding: 6px 10px 4px;
  }
  .palette {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    border: 0;
    background: none;
    border-radius: 8px;
    padding: 7px 10px;
    cursor: pointer;
    text-align: left;
    color: var(--text);
  }
  .palette:hover {
    background: var(--surface-2);
  }
  .palette[aria-checked="true"] {
    background: var(--select);
  }
  .radio {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    border: 1.5px solid var(--muted);
    display: grid;
    place-items: center;
    flex: none;
  }
  [aria-checked="true"] .radio {
    border-color: var(--accent);
  }
  [aria-checked="true"] .radio::after {
    content: "";
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--accent);
  }
  .name {
    flex: 1;
  }
  [aria-checked="true"] .name {
    font-weight: 600;
  }
  .swatches {
    display: flex;
    gap: 3px;
  }
  .swatches i {
    width: 12px;
    height: 12px;
    border-radius: 4px;
    background: linear-gradient(
      145deg,
      color-mix(in oklab, var(--c), white 15%),
      var(--c)
    );
  }
  .seg {
    display: flex;
    margin: 8px 2px 2px;
  }
  .seg button {
    flex: 1;
  }
</style>
