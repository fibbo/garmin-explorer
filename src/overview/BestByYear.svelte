<!-- The fastest 5 km to marathon of each year, as a table. -->
<script lang="ts">
  import { BEST_LABELS } from "../data-format";
  import { formatDate, formatDuration } from "../format";
  import { openActivity } from "../state.svelte";
  import type { Activity } from "../types";
  import { bestByYear } from "./best-by-year";

  let { activities, year }: { activities: Activity[]; year: string } = $props();

  const table = $derived(bestByYear(activities));
</script>

{#if table.rows.length}
  <div class="card">
    <div class="card-h">
      <h2>Best times by year</h2>
      <span class="hint">Fastest stretch in any run, stops included</span>
    </div>
    <div class="card-b table-wrap">
      <table>
        <thead>
          <tr>
            <th>Year</th>
            {#each table.columns as i (i)}<th>{BEST_LABELS[i]}</th>{/each}
          </tr>
        </thead>
        <tbody>
          {#each table.rows as row (row.year)}
            <tr class:active={String(row.year) === year}>
              <td>{row.year}</td>
              {#each row.cells as cell, k (table.columns[k])}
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
  .hint {
    color: var(--muted);
    font-size: 12.5px;
  }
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
