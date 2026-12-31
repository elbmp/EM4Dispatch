import { describe, expect, it } from 'vitest';
import { drawElbstadtMarkers, hitsPin, pinScale, vehicleImageScale, type ElbstadtMarkerInput } from './elbstadt-markers';
import type { EventItem, Vehicle } from './types';

function recordingContext() {
  const calls: Array<{ name: string; args: unknown[] }> = [];
  const ctx = new Proxy(
    {},
    {
      get: (_target, name: string) => (...args: unknown[]) => void calls.push({ name, args }),
      set: () => true,
    },
  ) as unknown as CanvasRenderingContext2D;
  return { ctx, names: () => calls.map((call) => call.name), of: (name: string) => calls.filter((call) => call.name === name) };
}

const vehicle = (id: number, status: number) => ({ id, status, x: id * 10, y: -id * 10 }) as Vehicle;
const event = (id: number, extra: Partial<EventItem> = {}) =>
  ({ id, x: 50, y: -50, created_by: 'game', game_event_id: String(id), ...extra }) as EventItem;
const car = {} as CanvasImageSource;
const symbol = {} as CanvasImageSource;

function draw(overrides: Partial<ElbstadtMarkerInput>) {
  const context = recordingContext();
  drawElbstadtMarkers(context.ctx, {
    events: [],
    vehicles: [],
    bounds: { min_x: 0, min_y: 0, max_x: 1000, max_y: 500 },
    view: { width: 1000, height: 500, natural: { w: 1000, h: 500 }, zoom: 2, pan: { x: 0, y: 0 } },
    highlightedEventId: null,
    highlightedVehicleId: null,
    eventMarkerKind: () => 'fire',
    eventColor: () => '#c80000',
    eventInk: () => '#fff',
    eventIcon: () => symbol,
    eventProgress: () => ({ assigned: 0, arrived: 0 }),
    vehicleCutout: () => ({ image: car, width: 60, height: 30 }),
    statusColor: () => '#000',
    statusInk: () => '#fff',
    statusText: String,
    font: 'sans-serif',
    pixelsPerMeter: 2,
    ...overrides,
  });
  return context;
}

describe('Kartensymbole Elbstadt', () => {
  it('zeichnet erst alle Wagen, dann alle Statusfelder, dann die Nadeln', () => {
    const context = draw({ vehicles: [vehicle(1, 3), vehicle(2, 4)], events: [event(1)] });
    const order = context.names().filter((name) => name === 'drawImage' || name === 'fillText');
    expect(order).toEqual(['drawImage', 'drawImage', 'fillText', 'fillText', 'drawImage']);
  });

  it('zeigt in der Stadtansicht nur Statusfelder', () => {
    const context = draw({ vehicles: [vehicle(1, 3)], pixelsPerMeter: 0.4 });
    expect(context.of('drawImage')).toHaveLength(0);
    expect(context.of('fillText')[0].args[0]).toBe('3');
  });

  it('behält ohne hinterlegten Maßstab die Bilder', () => {
    expect(vehicleImageScale(null)).toBe(1);
    expect(draw({ vehicles: [vehicle(1, 3)], pixelsPerMeter: null }).of('drawImage')).toHaveLength(1);
  });

  it('zeichnet das hervorgehobene Fahrzeug und den gewählten Einsatz zuletzt', () => {
    const vehicles = draw({ vehicles: [vehicle(1, 3), vehicle(2, 4)], highlightedVehicleId: 1 });
    expect(vehicles.of('fillText').map((call) => call.args[0])).toEqual(['4', '3']);

    const kinds: string[] = [];
    draw({
      events: [event(1), event(2)],
      highlightedEventId: 1,
      eventMarkerKind: (item) => String(item.id),
      eventColor: (kind) => (kinds.push(kind), '#000'),
    });
    expect(kinds).toEqual(['2', '1']);
  });

  it('zeigt im Ring den Anteil der eingetroffenen Fahrzeuge', () => {
    const arcs = (assigned: number, arrived: number) =>
      draw({ events: [event(1)], eventProgress: () => ({ assigned, arrived }) }).of('arc').slice(1);
    expect(arcs(0, 0)).toHaveLength(0);
    expect(arcs(4, 0)).toHaveLength(1);
    const [, share] = arcs(4, 1);
    expect(Number(share.args[4]) - Number(share.args[3])).toBeCloseTo(Math.PI / 2);
  });

  it('strichelt den Ring, solange das Spiel den Einsatz nicht bestätigt hat', () => {
    const pending = draw({ events: [event(1, { created_by: 'frontend', game_event_id: null })] });
    expect(pending.of('setLineDash')[0].args[0]).toEqual([3, 4]);
  });

  it('hält die Nadel in jeder Zoomstufe schmaler als ein Wagenbild', () => {
    for (const pixelsPerMeter of [0.6, 0.9, 1.3, 2.6]) {
      expect(38 * pinScale(pixelsPerMeter, false)).toBeLessThan(54 * vehicleImageScale(pixelsPerMeter));
    }
  });

  it('trifft Kopf und Spitze der Nadel, nicht die Fläche daneben', () => {
    const scale = pinScale(2, false);
    expect(hitsPin(0, -29, scale)).toBe(true);
    expect(hitsPin(11, -28, scale)).toBe(true);
    expect(hitsPin(3, 2, scale)).toBe(true);
    expect(hitsPin(15, 0, scale)).toBe(false);
  });
});
