import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import IncidentHeatmap from './IncidentHeatmap.svelte';

describe('Einsatz-Heatmap', () => {
  it('lässt sich über die Kartensteuerung vergrößern und wieder einpassen', async () => {
    const { container } = render(IncidentHeatmap, {
      imageUrl: '/map.png',
      points: [{ x: 50, y: -50 }],
      bounds: { min_x: 0, min_y: 0, max_x: 100, max_y: 100 },
    });
    const scene = container.querySelector<HTMLElement>('.scene');

    await fireEvent.click(screen.getByRole('button', { name: 'Heatmap vergrößern' }));
    expect(scene?.style.transform).toContain('scale(1.25)');
    expect((screen.getByRole('button', { name: 'Heatmap einpassen' }) as HTMLButtonElement).disabled).toBe(false);

    await fireEvent.click(screen.getByRole('button', { name: 'Heatmap einpassen' }));
    expect(scene?.style.transform).toContain('scale(1)');
    expect((screen.getByRole('button', { name: 'Heatmap einpassen' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('schneidet den Rahmen der Karte ab, damit die Einsatzorte auf dem Bild sitzen', async () => {
    const { container } = render(IncidentHeatmap, {
      imageUrl: '/map.png',
      points: [],
      bounds: { min_x: 0, min_y: 0, max_x: 100, max_y: 100 },
      contentRect: { x: 100, y: 200, width: 4000, height: 4000 },
    });
    const image = container.querySelector('img')!;
    Object.defineProperties(image, { naturalWidth: { value: 4200 }, naturalHeight: { value: 4400 } });
    await fireEvent.load(image);
    expect(image.style.left).toBe('-2.5%');
    expect(image.style.top).toBe('-5%');
    expect(image.style.width).toBe('105%');
    expect(parseFloat(image.style.height)).toBeCloseTo(110);
  });
});
