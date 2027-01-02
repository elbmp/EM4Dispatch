import { describe, expect, it } from 'vitest';
import { heatmapDensity, heatmapPixels, visibleHeatmapPoints } from './heatmap';

describe('Einsatz-Heatmap', () => {
  it('ordnet Spielkoordinaten dem tatsächlichen Kartenausschnitt zu', () => {
    const points = visibleHeatmapPoints(
      [
        { x: 50, y: -50 },
        { x: 150, y: -50 },
      ],
      { min_x: 0, min_y: 0, max_x: 100, max_y: 100 },
      { width: 400, height: 200, natural: { w: 1000, h: 500 }, zoom: 1, pan: { x: 0, y: 0 } },
    );
    expect(points).toEqual([{ x: 200, y: 100 }]);
  });

  it('wendet Zoom und Verschiebung auf die Einsatzorte an', () => {
    const points = visibleHeatmapPoints(
      [{ x: 50, y: -50 }],
      { min_x: 0, min_y: 0, max_x: 100, max_y: 100 },
      { width: 400, height: 200, natural: { w: 1000, h: 500 }, zoom: 2, pan: { x: -100, y: -50 } },
    );
    expect(points).toEqual([{ x: 300, y: 150 }]);
  });

  it('lässt erst mehrere Einsätze an einem Ort hell werden', () => {
    const bounds = { min_x: 0, min_y: 0, max_x: 100, max_y: 100 };
    const spot = { x: 50, y: -50 };
    const center = (count: number) => {
      const density = heatmapDensity(Array(count).fill(spot), bounds, 64);
      return { peak: density.peak, green: heatmapPixels(density)[(32 * 64 + 32) * 4 + 1] };
    };
    expect(center(1).peak).toBe(4);
    expect(center(12).peak).toBeCloseTo(12);
    expect(center(12).green).toBe(240);
    expect(center(1).green).toBeLessThan(100);
  });
});
