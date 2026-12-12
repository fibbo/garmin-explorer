<!-- The plan as a calendar: a row per week with its sessions, the activities done and the week's totals. -->
<script lang="ts">
  import { MONTHS, pad2, WEEKDAYS } from "../format";
  import { sportColor } from "../sports";
  import type { CalendarDay, CalendarWeek, WeekTotals } from "./calendar";
  import SessionDetail from "./SessionDetail.svelte";

  let { weeks, hasPlan }: { weeks: CalendarWeek[]; hasPlan: boolean } =
    $props();

  type Session = CalendarDay["sessions"][number];

  const HEADS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  let open = $state.raw<{ session: Session; date: string } | null>(null);

  const dayOfMonth = (day: string) => Number(day.slice(8));
  const month = (day: string) => MONTHS[Number(day.slice(5, 7)) - 1];
  /** The day of the month, with the month on the 1st */
  const dayLabel = (day: string) =>
    dayOfMonth(day) === 1 ? `1 ${month(day)}` : String(dayOfMonth(day));
  const weekday = (day: string) =>
    WEEKDAYS[new Date(`${day}T00:00:00Z`).getUTCDay()];

  const formatKm = (km: number) => (km % 1 ? km.toFixed(1) : String(km));
  const formatTime = (minutes: number) =>
    `${Math.floor(minutes / 60)}:${pad2(minutes % 60)}`;
</script>

<!-- Distance and time on two lines, or on one line on phones -->
{#snippet totals(t: WeekTotals, prefix = "")}
  <span class="part">{prefix}{formatKm(t.runKm)} km</span><span class="sep"
    >{" · "}</span
  ><span class="part">{formatTime(t.minutes)} h</span>
{/snippet}

<div class="cal-box">
  <div class="cal">
    <div class="row head">
      <div class="wk"></div>
      {#each HEADS as h (h)}<div class="h">{h}</div>{/each}
      <div class="tot h">Total</div>
    </div>
    {#each weeks as week (week.start)}
      <div class="row">
        <div class="wk">
          <b>{week.label}</b>
          <span>{dayOfMonth(week.start)} {month(week.start)}</span>
        </div>
        {#each week.days as day (day.date)}
          <div
            class="day"
            class:rest={day.rest}
            class:today={day.isToday}
            style:border-left-color={day.sessions.length
              ? sportColor(day.sessions[0].sport)
              : undefined}
          >
            <div class="n">
              <span>{dayLabel(day.date)}</span>
              <span class="marks">
                {#each day.sessions as s (s.id)}
                  {#if s.status === "done"}<span class="ok" title="Done">✓</span
                    >{:else if s.status === "missed"}<span
                      class="miss"
                      title="Missed">✗</span
                    >{:else if s.status === "moved" && s.movedTo}<span
                      class="moved"
                      title="Moved to {weekday(s.movedTo)}"
                      >→<span class="wd"> {weekday(s.movedTo)}</span></span
                    >{/if}
                {/each}
              </span>
            </div>
            {#each day.sessions as s, i (s.id)}
              <button
                class="session"
                title={s.title}
                onclick={() => (open = { session: s, date: day.date })}
              >
                <span class="t">
                  {#if i > 0}<i
                      class="dot"
                      style:background={sportColor(s.sport)}
                    ></i>{/if}<span class="title">{s.title}</span
                  >{#if s.changed}<i
                      class="changed"
                      title="Changed in the last update"
                    ></i>{/if}
                </span>
                <span class="s">{s.short}</span>
              </button>
            {/each}
            {#if day.rest && hasPlan}
              <div class="t rest-t">Rest</div>
            {/if}
            {#each day.extra as a (a.id)}
              <a class="extra" href="#/a/{a.id}" title={a.name}>+ {a.name}</a>
            {/each}
          </div>
        {/each}
        <div class="tot num">
          <div title="Planned running distance and total time">
            {#if week.planned.minutes}{@render totals(
                week.planned,
              )}{:else}–{/if}
          </div>
          {#if week.actual}
            <div class="actual" title="Done: running distance and total time">
              {@render totals(week.actual, "done ")}
            </div>
          {/if}
        </div>
      </div>
    {/each}
  </div>
</div>

{#if open}
  <SessionDetail
    session={open.session}
    date={open.date}
    onclose={() => (open = null)}
  />
{/if}

<style>
  .cal-box {
    container-type: inline-size;
  }
  .cal {
    --cols: 76px repeat(7, minmax(0, 1fr)) 84px;
    display: grid;
    gap: 4px;
  }
  .row {
    display: grid;
    grid-template-columns: var(--cols);
    gap: 4px;
  }
  .h {
    font-size: 12px;
    color: var(--muted);
    text-align: center;
  }
  .wk {
    font-size: 12px;
    color: var(--muted);
    display: flex;
    flex-direction: column;
    justify-content: center;
    line-height: 1.3;
  }
  .wk b {
    color: var(--text-2);
    font-weight: 600;
  }
  .day {
    background: var(--surface-2);
    border-radius: 6px;
    border-left: 3px solid transparent;
    padding: 4px 6px 6px;
    min-height: 62px;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .day.rest {
    background: none;
    border: 1px dashed var(--border);
  }
  .day.today {
    outline: 2px solid var(--accent);
    outline-offset: -1px;
  }
  .n {
    font-size: 11.5px;
    color: var(--muted);
    display: flex;
    justify-content: space-between;
    gap: 4px;
    white-space: nowrap;
  }
  .marks {
    display: flex;
    gap: 4px;
    font-weight: 700;
  }
  .ok {
    color: var(--ok);
  }
  .miss {
    color: var(--bad);
  }
  .moved {
    color: var(--text-2);
    font-weight: 600;
  }
  .session {
    border: 0;
    background: none;
    padding: 0;
    margin: 0;
    text-align: left;
    cursor: pointer;
    display: flex;
    flex-direction: column;
    min-width: 0;
    border-radius: 4px;
  }
  .session:hover .title {
    text-decoration: underline;
    text-decoration-color: var(--muted);
  }
  .t {
    font-weight: 600;
    font-size: 12.5px;
    line-height: 1.3;
    display: flex;
    align-items: flex-start;
    gap: 4px;
    min-width: 0;
    max-width: 100%;
  }
  .title,
  .s {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
    overflow-wrap: break-word;
  }
  .extra {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .s {
    font-size: 11.5px;
    line-height: 1.3;
    color: var(--text-2);
    max-width: 100%;
  }
  .rest-t {
    color: var(--muted);
    font-weight: 500;
  }
  .changed {
    flex: none;
    margin-top: 5px;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--accent);
  }
  .dot {
    width: 6px;
    height: 6px;
    margin-top: 5px;
  }
  .extra {
    font-size: 11.5px;
    color: var(--muted);
    text-decoration: none;
  }
  .extra:hover {
    color: var(--text);
    text-decoration: underline;
  }
  .tot {
    font-size: 12px;
    color: var(--text-2);
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: flex-end;
    text-align: right;
    white-space: nowrap;
  }
  .tot.h {
    color: var(--muted);
  }
  .actual {
    color: var(--muted);
    margin-top: 2px;
  }
  .part {
    display: block;
  }
  .sep {
    display: none;
  }

  /* Narrow: next to the activity list or on a phone */
  @container (max-width: 800px) {
    .row {
      grid-template-columns: repeat(7, minmax(0, 1fr));
      gap: 3px;
    }
    .row:not(.head) {
      margin-top: 6px;
    }
    .head .wk,
    .head .tot {
      display: none;
    }
    .wk {
      grid-row: 1;
      grid-column: 1 / 4;
      flex-direction: row;
      gap: 6px;
      justify-content: flex-start;
      align-items: baseline;
    }
    .tot {
      grid-row: 1;
      grid-column: 4 / -1;
      flex-direction: row;
      flex-wrap: wrap;
      justify-content: flex-end;
      align-items: baseline;
      column-gap: 8px;
      font-size: 11.5px;
    }
    .day {
      padding: 3px 4px 4px;
      min-height: 46px;
      border-left-width: 2px;
    }
    .s,
    .wd {
      display: none;
    }
    .part,
    .sep {
      display: inline;
    }
    .title {
      display: block;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    .actual {
      margin-top: 0;
    }
    .t {
      font-size: 11px;
    }
  }
</style>
