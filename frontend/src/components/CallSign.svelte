<script lang="ts">
  import { isElbstadt } from '../lib/mod-brand';
  import { app } from '../lib/state.svelte';

  let { name }: { name: string } = $props();

  // Nur OPTA-Rufnamen bekommen den Funknamen davor, "VAW 48" oder "FuStW 3" nicht.
  const prefixed = $derived(isElbstadt(app.modId) && /^\d\d[-/]\d\d-\d\d$/.test(name));
</script>

{#if prefixed}<span class="call-prefix">ELB&nbsp;</span>{/if}{name}
