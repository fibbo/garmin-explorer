<script lang="ts">
  import { ICONS } from "./icons";
  import { activityIcon, sportColor } from "./sports";
  import type { SportKey } from "./types";

  let { sport, type }: { sport: SportKey; type?: string } = $props();
</script>

<span class="badge" style:--c={sportColor(sport)}
  ><svg viewBox="0 -960 960 960" fill="currentColor"
    >{@html ICONS[activityIcon(type, sport)]}</svg
  ></span
>
