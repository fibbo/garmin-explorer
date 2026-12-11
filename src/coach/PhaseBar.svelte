<!-- The season outline from today to the end of the last phase, each phase as wide as it is long, with a legend. -->
<script lang="ts">
  import type { PlanPhase } from "../data-format";
  import { daysBetween, type Day } from "../days";
  import { MONTHS } from "../format";

  let { phases, today }: { phases: PlanPhase[]; today: Day } = $props();

  const COLORS = [
    "--sport-bike",
    "--sport-swim",
    "--sport-strength",
    "--sport-run",
    "--sport-hike",
    "--sport-other",
  ];

  // The color comes from the place in the whole plan, so it stays when earlier phases end
  const segments = $derived(
    phases
      .map((p, i) => ({
        ...p,
        color: `var(${COLORS[i % COLORS.length]})`,
        until: `${MONTHS[Number(p.end.slice(5, 7)) - 1]} ${p.end.slice(0, 4)}`,
      }))
      .filter((p) => p.end >= today)
      .map((p) => ({
        ...p,
        days: daysBetween(p.start > today ? p.start : today, p.end) + 1,
      })),
  );
</script>

{#if segments.length}
  <div class="phases" aria-hidden="true">
    {#each segments as p, i (i)}
      <div
        class="phase"
        style:flex-grow={p.days}
        style:background={p.color}
      ></div>
    {/each}
  </div>
  <ul class="legend">
    {#each segments as p, i (i)}
      <li title={p.focus}>
        <i class="dot" style:background={p.color}></i><b>{p.name}</b>
        <span>to {p.until}</span>
      </li>
    {/each}
  </ul>
{/if}

<style>
  .phases {
    display: flex;
    gap: 2px;
    height: 8px;
    margin-top: 14px;
    border-radius: 4px;
    overflow: hidden;
  }
  .phase {
    flex-basis: 0;
    min-width: 3px;
  }
  .legend {
    list-style: none;
    margin: 8px 0 0;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 4px 16px;
    font-size: 12.5px;
  }
  li {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  b {
    font-weight: 600;
  }
  span {
    color: var(--muted);
  }
</style>
