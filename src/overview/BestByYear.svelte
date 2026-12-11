<!-- The best times of each year over set distances, per sport, as a table. -->
<script lang="ts">
  import { BEST, type BestSport } from "../data-format";
  import { formatDate, formatDuration } from "../format";
  import { openActivity } from "../state.svelte";
  import type { Activity } from "../types";
  import { bestByYear } from "./best-by-year";

  let { activities, year }: { activities: Activity[]; year: string } = $props();

  const SPORT_LABELS: Record<BestSport, string> = {
    run: "Run",
    bike: "Ride",
    hike: "Hike",
  };

  const tables = $derived(
    (Object.keys(BEST) as BestSport[])
      .map((sport) => ({ sport, table: bestByYear(sport, activities) }))
      .filter(({ table }) => table.rows.length),
  );
  let chosen = $state<BestSport>("run");
  const shown = $derived(
    tables.find(({ sport }) => sport === chosen) ?? tables[0],
  );
  const table = $derived(shown?.table);
</script>

{#if shown && table}
  <div class="card">
    <div class="card-h">
      <h2>Best times by year</h2>
      {#if tables.length > 1}
        <div class="seg" role="group" aria-label="Sport">
          {#each tables as { sport } (sport)}<button
              aria-pressed={sport === shown.sport}
              onclick={() => (chosen = sport)}>{SPORT_LABELS[sport]}</button
            >{/each}
        </div>
      {/if}
      <span class="hint">Fastest stretch, stops included</span>
    </div>
    <div class="card-b table-wrap">
      <table>
        <thead>
          <tr>
            <th>Year</th>
            {#each table.columns as distanceIndex (distanceIndex)}<th
                >{BEST[shown.sport].labels[distanceIndex]}</th
              >{/each}
          </tr>
        </thead>
        <tbody>
          {#each table.rows as row (row.year)}
            <tr class:active={String(row.year) === year}>
              <td>{row.year}</td>
              {#each row.cells as cell, column (table.columns[column])}
                <td>
                  {#if cell}
                    <button
                      class="time"
                      class:best={cell.allTime}
                      title="{cell.activity.name} · {formatDate(
                        cell.activity.localStart,
                      )}{cell.allTime ? ' · all-time best' : ''}"
                      onclick={() => openActivity(cell.activity.id)}
                      >{formatDuration(cell.seconds)}</button
                    >
                  {:else}–{/if}
                </td>
              {/each}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </div>
{/if}

<style>
  .time {
    all: unset;
    cursor: pointer;
    border-radius: 4px;
    padding: 1px 4px;
    margin: -1px -4px;
  }
  .time:hover {
    background: var(--surface-2);
  }
  .time:focus-visible {
    outline: 2px solid var(--accent);
  }
  .best {
    color: var(--accent);
    font-weight: 600;
  }
</style>
