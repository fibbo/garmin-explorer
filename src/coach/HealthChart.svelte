<!-- One health value per day as a line (or bars), with an optional band. Days without a value stay gaps. -->
<script lang="ts">
  import { onMount } from "svelte";
  import uPlot from "uplot";
  import type { Day } from "../days";
  import { withAlpha } from "../detail/charts";
  import { cssVar } from "../dom";
  import { MONTHS } from "../format";
  import { watchTheme } from "../theme.svelte";

  let {
    name,
    dates,
    values,
    colorVar,
    format,
    band,
    bars = false,
  }: {
    name: string;
    dates: Day[];
    values: (number | null)[];
    colorVar: string;
    /** The value with its unit */
    format: (value: number) => string;
    /** Lower and upper edge of a band behind the line */
    band?: { low: (number | null)[]; high: (number | null)[] };
    bars?: boolean;
  } = $props();

  const FONT = "11px system-ui, sans-serif";
  const DAY_S = 86_400;

  let plotArea: HTMLElement;
  let plot: uPlot;
  let width = $state(0);
  let hover = $state<number | null>(null);

  const data = $derived.by((): uPlot.AlignedData => {
    const x = dates.map((d) => Date.parse(`${d}T00:00:00Z`) / 1000);
    return band ? [x, values, band.high, band.low] : [x, values];
  });
  const average = $derived.by(() => {
    const defined = values.filter((v) => v != null);
    return defined.length
      ? `avg ${format(defined.reduce((a, b) => a + b, 0) / defined.length)}`
      : "no data";
  });
  /** The average, or the day under the cursor */
  const valueText = $derived.by(() => {
    if (hover == null || !dates[hover]) return average;
    const v = values[hover];
    return `${formatDay(dates[hover])}: ${v == null ? "–" : format(v)}`;
  });

  function formatDay(day: Day) {
    return `${Number(day.slice(8))} ${MONTHS[Number(day.slice(5, 7)) - 1]}`;
  }

  function options(): uPlot.Options {
    const color = () => cssVar(colorVar),
      muted = () => cssVar("--muted"),
      border = () => cssVar("--border");
    const edge: uPlot.Series = {
      stroke: () => withAlpha(color(), 0.35),
      width: 1,
      points: { show: false },
    };
    return {
      width: plotArea.clientWidth,
      height: 120,
      padding: [8, 8, 0, 0],
      legend: { show: false },
      tzDate: (ts) => uPlot.tzDate(new Date(ts * 1000), "Etc/UTC"),
      scales: {
        x: { time: true },
        y: {
          range: (_u, min, max) => {
            if (min == null || max == null || !isFinite(min)) return [0, 1];
            if (bars) return [0, max > 0 ? max * 1.1 : 1];
            const margin = Math.max((max - min) * 0.15, 1);
            return [min - margin, max + margin];
          },
        },
      },
      axes: [
        {
          size: 22,
          gap: 3,
          font: FONT,
          stroke: muted,
          space: 56,
          grid: { show: false },
          ticks: { size: 3, width: 1, stroke: border },
          values: (_u, splits, _axis, _space, step) =>
            splits.map((s) => {
              const d = new Date(s * 1000);
              const month = MONTHS[d.getUTCMonth()];
              return step >= 28 * DAY_S ? month : `${d.getUTCDate()} ${month}`;
            }),
        },
        {
          size: 34,
          gap: 4,
          font: FONT,
          stroke: muted,
          space: 24,
          grid: { stroke: border, width: 1 },
          ticks: { show: false },
        },
      ],
      series: [
        {},
        {
          stroke: color,
          width: bars ? 0 : 1.75,
          fill: bars ? color : undefined,
          paths: bars
            ? uPlot.paths.bars!({ size: [0.7, 6], align: 0 })
            : undefined,
          points: { show: false },
        },
        ...(band ? [edge, edge] : []),
      ],
      bands: band
        ? [{ series: [2, 3], fill: () => withAlpha(color(), 0.14) }]
        : undefined,
      cursor: {
        y: false,
        drag: { x: false, y: false },
        points: {
          // No points on the band edges
          size: (_u, i) => (i === 1 ? 9 : 0),
          width: (_u, i) => (i === 1 ? 1.5 : 0),
          stroke: () => cssVar("--surface"),
          fill: color,
        },
      },
      hooks: {
        setCursor: [(u) => (hover = u.cursor.idx ?? null)],
      },
    };
  }

  onMount(() => {
    plot = new uPlot(options(), data, plotArea);
    return () => plot.destroy();
  });

  $effect(() => {
    plot.setData(data);
  });

  $effect(() => {
    if (width && plot.width !== Math.round(width))
      plot.setSize({ width: Math.round(width), height: plot.height });
  });

  $effect(() => {
    watchTheme();
    plot.redraw(false);
  });
</script>

<div class="chart">
  <div class="chart-h">
    <span class="name">{name}</span>
    <span class="val num">{valueText}</span>
  </div>
  <div class="chart-w" bind:this={plotArea} bind:clientWidth={width}></div>
</div>

<style>
  .chart {
    background: var(--surface-2);
    border-radius: 8px;
    padding: 8px 8px 4px;
    min-width: 0;
  }
  .chart-h {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 8px;
    font-size: 12.5px;
    padding: 0 2px 2px;
  }
  .name {
    font-weight: 600;
    white-space: nowrap;
  }
  .val {
    color: var(--text-2);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .chart-w {
    min-width: 0;
  }
</style>
