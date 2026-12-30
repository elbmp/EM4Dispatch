<script lang="ts">
  import { diffCount, diffLines, foldDiff } from '../../lib/line-diff';

  let { before, after }: { before: string; after: string } = $props();

  const lines = $derived(diffLines(before, after));
  const count = $derived(diffCount(lines));
  const rows = $derived(foldDiff(lines));
</script>

{#if count.added + count.removed === 0}
  <p class="none">Keine Änderungen.</p>
{:else}
  <p class="count"><b class="add">+{count.added}</b> <b class="del">-{count.removed}</b> {count.added + count.removed === 1 ? 'Zeile' : 'Zeilen'}</p>
  <div class="diff" role="table" aria-label="Geänderte Zeilen">
    {#each rows as line, index (index)}
      {#if line.kind === 'gap'}
        <div class="gap" role="row"><span role="cell">{line.count} {line.count === 1 ? 'Zeile' : 'Zeilen'} unverändert</span></div>
      {:else}
        <div class="line {line.kind}" role="row">
          <span class="number" role="cell">{line.old ?? ''}</span>
          <span class="number" role="cell">{line.new ?? ''}</span>
          <span class="sign" role="cell" aria-label={line.kind === 'add' ? 'neu' : line.kind === 'del' ? 'entfernt' : 'unverändert'}>{line.kind === 'add' ? '+' : line.kind === 'del' ? '-' : ''}</span>
          <span class="text" role="cell">{#each line.pieces as piece, at (at)}{#if piece.changed}<mark>{piece.text}</mark>{:else}{piece.text}{/if}{/each}</span>
        </div>
      {/if}
    {/each}
  </div>
{/if}

<style>
  .none,
  .count {
    margin: 0;
    color: var(--text-dim);
  }
  .count .add {
    color: var(--good-text);
  }
  .count .del {
    color: var(--danger-text);
  }
  .diff {
    overflow: hidden;
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
    background: var(--bg);
    font: 14px/1.6 ui-monospace, Consolas, monospace;
  }
  .line {
    display: grid;
    grid-template-columns: 38px 38px 20px minmax(0, 1fr);
    min-height: 23px;
  }
  .number {
    padding-right: 8px;
    color: var(--text-dim);
    text-align: right;
    user-select: none;
  }
  .sign {
    text-align: center;
    user-select: none;
  }
  .text {
    padding-right: 12px;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .line.add {
    background: color-mix(in srgb, var(--good) 13%, transparent);
  }
  .line.del {
    background: color-mix(in srgb, #e5484d 13%, transparent);
  }
  mark {
    border-radius: 3px;
    background: color-mix(in srgb, var(--good) 38%, transparent);
    color: inherit;
  }
  .del mark {
    background: color-mix(in srgb, #e5484d 38%, transparent);
  }
  .gap {
    padding: 3px 12px 3px 96px;
    background: var(--bg-raised);
    color: var(--text-dim);
    font-family: 'DM Sans', sans-serif;
  }
  @media (max-width: 700px) {
    .line {
      grid-template-columns: 0 30px 16px minmax(0, 1fr);
    }
    .number:first-child {
      overflow: hidden;
      padding: 0;
    }
    .gap {
      padding-left: 46px;
    }
  }
</style>
