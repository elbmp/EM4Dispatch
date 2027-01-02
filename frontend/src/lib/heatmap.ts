import { toScreen, worldToCanvas, type MapView, type Point } from './mapview';
import type { MapBounds } from './types';

export function visibleHeatmapPoints(points: Point[], bounds: MapBounds, view: MapView): Point[] {
  return points
    .filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y))
    .map((point) => toScreen(worldToCanvas(point, bounds, view), view))
    .filter((point) => point.x >= 0 && point.y >= 0 && point.x <= view.width && point.y <= view.height);
}

const FULL_MAP: MapView = { width: 1, height: 1, natural: { w: 1, h: 1 }, zoom: 1, pan: { x: 0, y: 0 } };
const SPREAD = 0.034; // Anteil der Kartenbreite
const MIN_PEAK = 4;

/** Dichte der Einsätze auf einem size x size großen Raster der Karte. Ein einzelner Einsatz zählt an seinem Ort 1. */
export function heatmapDensity(points: Point[], bounds: MapBounds, size: number): { values: Float32Array; peak: number } {
  const values = new Float32Array(size * size);
  const sigma = SPREAD * size;
  const reach = Math.ceil(sigma * 4);
  for (const point of visibleHeatmapPoints(points, bounds, FULL_MAP)) {
    const px = point.x * size;
    const py = point.y * size;
    for (let y = Math.max(0, Math.floor(py - reach)); y <= Math.min(size - 1, py + reach); y += 1) {
      for (let x = Math.max(0, Math.floor(px - reach)); x <= Math.min(size - 1, px + reach); x += 1) {
        values[y * size + x] += Math.exp(-((x - px) ** 2 + (y - py) ** 2) / (2 * sigma * sigma));
      }
    }
  }
  // Ohne Untergrenze wäre schon ein einzelner Einsatz der hellste Punkt der Skala.
  return { values, peak: values.reduce((max, value) => Math.max(max, value), MIN_PEAK) };
}

const RAMP: Array<[at: number, r: number, g: number, b: number, alpha: number]> = [
  [0, 150, 40, 30, 0],
  [0.15, 190, 55, 35, 0.45],
  [0.4, 232, 100, 40, 0.66],
  [0.7, 245, 165, 60, 0.8],
  [1, 255, 240, 170, 0.9],
];

export const HEATMAP_GRADIENT = `linear-gradient(90deg, ${RAMP.map(([at, r, g, b]) => `rgb(${r} ${g} ${b}) ${at * 100}%`).join(', ')})`;

export function heatmapPixels({ values, peak }: { values: Float32Array; peak: number }): Uint8ClampedArray<ArrayBuffer> {
  const pixels = new Uint8ClampedArray(values.length * 4);
  values.forEach((value, index) => {
    const at = Math.min(1, value / peak);
    const upper = Math.max(1, RAMP.findIndex((stop) => at <= stop[0]));
    const from = RAMP[upper - 1];
    const to = RAMP[upper];
    const share = (at - from[0]) / (to[0] - from[0]);
    for (let channel = 0; channel < 4; channel += 1) {
      const value = from[channel + 1] + (to[channel + 1] - from[channel + 1]) * share;
      pixels[index * 4 + channel] = channel === 3 ? value * 255 : value;
    }
  });
  return pixels;
}
