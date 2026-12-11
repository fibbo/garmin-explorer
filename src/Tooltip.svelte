<!-- Popup next to the mouse with a title and one value per row, on the other side near the window edge. -->
<script lang="ts">
  export interface TooltipRow {
    label: string;
    value: string;
    /** Color of the dot before the label */
    color?: string;
  }

  let {
    x,
    y,
    title,
    rows,
    total,
  }: {
    /** Mouse position in the window */
    x: number;
    y: number;
    title: string;
    rows: TooltipRow[];
    /** Row under a line at the bottom */
    total?: TooltipRow;
  } = $props();

  let tooltip: HTMLElement;

  $effect(() => {
    const size = tooltip.getBoundingClientRect();
    let left = x + 14,
      top = y + 14;
    if (left + size.width > innerWidth - 8) left = x - size.width - 14;
    if (top + size.height > innerHeight - 8) top = y - size.height - 14;
    tooltip.style.left = left + "px";
    tooltip.style.top = top + "px";
  });
</script>

{#snippet row(r: TooltipRow, total = false)}
  <div class="row" class:total>
    <span class="label"
      >{#if r.color}<i class="dot" style:background={r.color}
        ></i>{/if}{r.label}</span
    ><b class="num">{r.value}</b>
  </div>
{/snippet}

<div class="tooltip" bind:this={tooltip}>
  <div class="title num">{title}</div>
  {#each rows as r (r.label)}
    {@render row(r)}
  {/each}
  {#if total}
    {@render row(total, true)}
  {/if}
</div>

<style>
  .tooltip {
    position: fixed;
    z-index: 1000;
    pointer-events: none;
    background: var(--surface);
    color: var(--text);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 8px 10px;
    font-size: 12.5px;
    box-shadow: 0 4px 16px #0000001f;
    min-width: 120px;
  }
  .title {
    font-weight: 600;
    margin-bottom: 4px;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 6px;
    justify-content: space-between;
  }
  .label {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--text-2);
  }
  .total {
    border-top: 1px solid var(--border);
    margin-top: 4px;
    padding-top: 4px;
  }
</style>
