<script lang="ts">
  import { inlineHtml, inlineText, type HandbookStation } from '../../lib/handbook';

  let { station = $bindable(), onvehicle }: { station: HandbookStation; onvehicle: (call: string) => void } = $props();

  const lists = $derived([['fz', 'Fahrzeuge'], ...(station.ab ? [['ab', 'Abrollbehälter']] : [])] as ['fz' | 'ab', string][]);

  // Gespeichert wird HTML, zu sehen sind dieselben Zeichen wie im Texteditor.
  function setText(index: number, value: string): void {
    station.text[index] = inlineHtml(value.replace(/\n+/g, ' '));
  }
</script>

<div class="form">
  {#each station.text as paragraph, index (index)}
    <label><span>Absatz {index + 1}</span><textarea rows="4" value={inlineText(paragraph)} oninput={(event) => setText(index, event.currentTarget.value)}></textarea></label>
  {/each}
  {#if station.poolText !== undefined}
    <label><span>Text zu den Springern</span><textarea rows="4" value={inlineText(station.poolText)} oninput={(event) => (station.poolText = inlineHtml(event.currentTarget.value.replace(/\n+/g, ' ')))}></textarea></label>
  {/if}
  {#each lists as [list, label] (list)}
    <h3>{label}</h3>
    {#each station[list]! as vehicle, index (index)}
      <fieldset onfocusin={() => onvehicle(vehicle[0])}>
        <legend>{vehicle[0]}</legend>
        <img src="/handbuch/bilder/{vehicle[1]}.webp" alt="" loading="lazy" onerror={(event) => ((event.currentTarget as HTMLElement).style.visibility = 'hidden')} />
        <div>
          {#if list === 'fz'}<label><span>Besatzung</span><input bind:value={station[list]![index]![2]} /></label>{/if}
          <label><span>Besonderheiten</span><textarea rows="2" value={inlineText(vehicle[3])} oninput={(event) => (station[list]![index]![3] = inlineHtml(event.currentTarget.value.replace(/\n+/g, ' ')))}></textarea></label>
        </div>
      </fieldset>
    {/each}
  {/each}
  <p>Einträge trennt ein Komma. Rufname, Bild und Lage ändert nur das Repo, daran hängen Karte und Rechner.</p>
</div>

<style>
  .form {
    flex: 1;
    min-height: 0;
    overflow: auto;
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 16px;
  }
  label {
    display: grid;
    gap: 4px;
  }
  label span {
    font-size: 14px;
    color: var(--text-dim);
  }
  input,
  textarea {
    box-sizing: border-box;
    width: 100%;
    resize: vertical;
  }
  h3 {
    margin: 8px 0 -4px;
    font-size: 18px;
  }
  fieldset {
    display: grid;
    grid-template-columns: 92px minmax(0, 1fr);
    gap: 14px;
    margin: 0;
    padding: 6px 14px 14px;
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
  }
  fieldset div {
    display: grid;
    gap: 8px;
  }
  legend {
    padding: 0 6px;
    font-weight: 700;
  }
  img {
    width: 92px;
    align-self: center;
  }
  p {
    margin: 0;
    font-size: 14px;
    color: var(--text-dim);
  }
</style>
