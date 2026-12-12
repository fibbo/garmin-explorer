<script lang="ts">
  import Coach from "./coach/Coach.svelte";
  import Detail from "./detail/Detail.svelte";
  import Sidebar from "./Sidebar.svelte";
  import { app } from "./state.svelte";

  let { hidden, onChange }: { hidden: boolean; onChange: () => void } =
    $props();

  let detailPane: HTMLElement;
  const activity = $derived(
    app.selectedId == null ? null : app.byId.get(app.selectedId),
  );

  $effect(() => {
    void app.selectedId;
    void app.detailOpen;
    detailPane.scrollTop = 0;
  });
</script>

<main
  class="view split"
  class:detail-open={app.detailOpen}
  class:list-open={app.listOpen}
  {hidden}
>
  <aside class="sidebar"><Sidebar /></aside>
  <section class="detail" id="detail" bind:this={detailPane}>
    {#if app.detailOpen && activity}
      {#key activity.id}
        <Detail {activity} />
      {/key}
    {:else}
      <Coach {onChange} />
    {/if}
  </section>
</main>

<style>
  .split {
    display: flex;
  }
  .sidebar {
    width: 360px;
    flex: none;
    display: flex;
    flex-direction: column;
    min-height: 0;
    background: var(--surface);
    border-right: 1px solid var(--border);
  }
  .detail {
    flex: 1;
    overflow-y: auto;
    min-width: 0;
  }
  @media (max-width: 760px) {
    .sidebar {
      width: 100%;
      border-right: 0;
    }
    .sidebar {
      display: none;
    }
    .list-open .sidebar {
      display: flex;
    }
    .list-open .detail {
      display: none;
    }
  }
</style>
