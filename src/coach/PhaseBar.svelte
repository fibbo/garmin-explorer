<!-- The season outline from today to the end of the last phase, each phase as wide as it is long. -->
<script lang="ts">
  import type { PlanPhase } from "../data-format";
  import { daysBetween, type Day } from "../days";
  import { MONTHS } from "../format";

  let { phases, today }: { phases: PlanPhase[]; today: Day } = $props();

  const COLORS = ["--s2", "--s3", "--s7", "--s8", "--s1", "--s5"];

  const segments = $derived(
    phases
      .filter((p) => p.end >= today)
      .map((p, i) => ({
        ...p,
        days: daysBetween(p.start > today ? p.start : today, p.end) + 1,
        color: `var(${COLORS[i % COLORS.length]})`,
        until: `${MONTHS[Number(p.end.slice(5, 7)) - 1]} ${p.end.slice(0, 4)}`,
      })),
  );
</script>

{#if segments.length}
  <div class="phases">
    {#each segments as p (p.start)}
      <div
        class="phase"
        style:flex-grow={p.days}
        style:background={p.color}
        title="{p.name}, {p.start} to {p.end}: {p.focus}"
      >
        {p.name} · to {p.until}
      </div>
    {/each}
  </div>
{/if}

<style>
  .phases {
    display: flex;
    gap: 2px;
    height: 22px;
    margin-top: 12px;
    border-radius: 6px;
    overflow: hidden;
  }
  .phase {
    flex-basis: 0;
    min-width: 4px;
    padding: 0 8px;
    line-height: 22px;
    color: #fff;
    font-size: 11.5px;
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
</style>
