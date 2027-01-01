import { eventIsPending, type MarkerLayerInput } from './map-layers';
import { worldToCanvas } from './mapview';
import type { Vehicle } from './types';

// Kartensymbole für Elbstadt: freigestellte Wagenbilder mit angesetztem
// Statusfeld, Einsätze als Nadel mit der Spitze auf dem Ort.

/** Freigestelltes Wagenbild, Maße in Bildschirmpixeln samt Rand. */
export interface VehicleCutout {
  image: CanvasImageSource;
  width: number;
  height: number;
}

export interface ElbstadtMarkerInput extends Omit<MarkerLayerInput, 'vehicleIcon' | 'vehicleOutline'> {
  vehicleCutout: (vehicle: Vehicle) => VehicleCutout | null;
  /** Schriftfarbe auf Nadel und Statusfeld, gelbe Flächen brauchen dunkle. */
  eventInk: (kind: string) => string;
  statusInk: (status: number | string) => string;
  font: string;
  /** Kartenmaßstab am Bildschirm, null ohne hinterlegten Maßstab. */
  pixelsPerMeter: number | null;
}

// Ab hier stehen die Wagen so dicht, dass sich ihre Bilder verdecken würden.
const CITY_PIXELS_PER_METER = 0.6;
const FULL_SIZE_PIXELS_PER_METER = 1.2;

/** Größe der Wagenbilder, 0 heißt nur noch Statusfelder. */
export function vehicleImageScale(pixelsPerMeter: number | null): number {
  if (pixelsPerMeter === null) return 1;
  if (pixelsPerMeter < CITY_PIXELS_PER_METER) return 0;
  return Math.max(0.65, Math.min(1, pixelsPerMeter / FULL_SIZE_PIXELS_PER_METER));
}

// Nadel mit 38 x 49 Pixeln, die Spitze liegt bei (19, 48), der Kopf um (19, 19).
const PIN_HEAD = 29;
const PIN_RADIUS = 18;
const PIN_RING_RADIUS = 13;

export function pinScale(pixelsPerMeter: number | null, highlighted: boolean): number {
  // Die Nadel schrumpft mit den Wagenbildern, damit sie in keiner Zoomstufe größer wirkt als die Fahrzeuge.
  return (highlighted ? 1.25 : 1) * Math.max(0.68, 0.8 * vehicleImageScale(pixelsPerMeter));
}

/** Trifft den Kopf der Nadel oder ihre Spitze, Abstände in Bildschirmpixeln vom Einsatzort. */
export function hitsPin(dx: number, dy: number, scale: number): boolean {
  return Math.hypot(dx, dy + PIN_HEAD * scale) <= PIN_RADIUS * scale || Math.hypot(dx, dy) <= 8;
}

function tracePin(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-3.5, -7, -17, -16, -17, -PIN_HEAD);
  ctx.arc(0, -PIN_HEAD, 17, Math.PI, 0);
  ctx.bezierCurveTo(17, -16, 3.5, -7, 0, 0);
  ctx.closePath();
}

function drawStatusField(
  ctx: CanvasRenderingContext2D,
  input: ElbstadtMarkerInput,
  status: number | string,
  x: number,
  y: number,
  width: number,
  height: number,
  fontSize: number,
  outline: string,
): void {
  const text = input.statusText(status);
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, 3);
  ctx.lineWidth = 2;
  ctx.strokeStyle = outline;
  ctx.stroke();
  ctx.fillStyle = input.statusColor(status);
  ctx.fill();
  ctx.fillStyle = input.statusInk(status);
  ctx.font = `700 ${fontSize}px ${input.font}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + width / 2, y + height / 2 + 0.5);
}

// Erwartet wie drawMarkerLayer einen Context mit Pan und Zoom. Drei Durchgänge:
// Bilder, Statusfelder, Nadeln. So verdeckt kein Nachbarwagen einen Status.
export function drawElbstadtMarkers(ctx: CanvasRenderingContext2D, input: ElbstadtMarkerInput): void {
  const { bounds, view } = input;
  const imageScale = vehicleImageScale(input.pixelsPerMeter);
  // Innerhalb von at() gelten Bildschirmpixel um den Ort, beim Herauszoomen schrumpft alles mit.
  const at = (item: { x: number; y: number }, scale: number, draw: () => void) => {
    const point = worldToCanvas(item, bounds, view);
    const factor = scale * Math.min(1 / view.zoom, 1);
    ctx.save();
    ctx.translate(point.x, point.y);
    ctx.scale(factor, factor);
    draw();
    ctx.restore();
  };

  const vehicles = [...input.vehicles]
    .sort((a, b) => Number(a.id === input.highlightedVehicleId) - Number(b.id === input.highlightedVehicleId))
    .map((vehicle) => ({
      vehicle,
      cutout: imageScale ? input.vehicleCutout(vehicle) : null,
      scale: vehicle.id === input.highlightedVehicleId ? 1.22 : 1,
    }));

  for (const { vehicle, cutout, scale } of vehicles) {
    if (!cutout) continue;
    at(vehicle, scale * imageScale, () =>
      ctx.drawImage(cutout.image, -cutout.width / 2, -cutout.height / 2, cutout.width, cutout.height),
    );
  }

  for (const { vehicle, cutout, scale } of vehicles) {
    at(vehicle, scale, () => {
      if (cutout) {
        const x = (cutout.width / 2) * imageScale - 13;
        const y = (cutout.height / 2) * imageScale - 13;
        drawStatusField(ctx, input, vehicle.status, x, y, 18, 17, 12.5, 'rgba(0, 0, 0, 0.6)');
      } else {
        drawStatusField(ctx, input, vehicle.status, -6.5, -6.5, 13, 13, 10.5, '#fff');
      }
    });
  }

  const events = [...input.events].sort(
    (a, b) => Number(a.id === input.highlightedEventId) - Number(b.id === input.highlightedEventId),
  );
  for (const event of events) {
    const kind = input.eventMarkerKind(event);
    const ink = input.eventInk(kind);
    const icon = input.eventIcon(kind);
    const { assigned, arrived } = input.eventProgress(event);
    const pending = eventIsPending(event);
    const ring = assigned > 0 || pending;
    at(event, pinScale(input.pixelsPerMeter, event.id === input.highlightedEventId), () => {
      tracePin(ctx);
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.stroke();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#fff';
      ctx.stroke();
      ctx.fillStyle = input.eventColor(kind);
      ctx.fill();

      ctx.lineWidth = 3;
      ctx.strokeStyle = ink;
      if (ring) {
        // Gestrichelt heißt, das Spiel hat den Einsatz noch nicht bestätigt.
        if (pending) ctx.setLineDash([3, 4]);
        ctx.globalAlpha = pending ? 0.8 : 0.35;
        ctx.beginPath();
        ctx.arc(0, -PIN_HEAD, PIN_RING_RADIUS, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
      }
      if (arrived > 0 && !pending) {
        ctx.beginPath();
        ctx.arc(0, -PIN_HEAD, PIN_RING_RADIUS, -Math.PI / 2, -Math.PI / 2 + Math.min(1, arrived / assigned) * Math.PI * 2);
        ctx.stroke();
      }
      if (icon) {
        const size = ring ? 15 : 20;
        ctx.drawImage(icon, -size / 2, -PIN_HEAD - size / 2, size, size);
      }
    });
  }
}

const CUTOUT_RESOLUTION = 3;
const CUTOUT_MARGIN = 4;
const OPAQUE = 90;

/**
 * Schneidet den leeren Rand und den weichen Schatten der Wagenbilder weg und
 * setzt eine weiße Kante, damit sich das Fahrzeug von der Karte abhebt.
 */
export function cutOutVehicle(source: HTMLImageElement): VehicleCutout | null {
  const canvas = document.createElement('canvas');
  canvas.width = source.naturalWidth;
  canvas.height = source.naturalHeight;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(source, 0, 0);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  let left = canvas.width;
  let top = canvas.height;
  let right = -1;
  let bottom = -1;
  for (let i = 3; i < pixels.data.length; i += 4) {
    if (pixels.data[i] <= OPAQUE) {
      pixels.data[i] = 0;
      continue;
    }
    const x = ((i - 3) / 4) % canvas.width;
    const y = Math.floor((i - 3) / 4 / canvas.width);
    if (x < left) left = x;
    if (x > right) right = x;
    if (y < top) top = y;
    if (y > bottom) bottom = y;
  }
  if (right < 0) return null;
  ctx.putImageData(pixels, 0, 0);
  const cropWidth = right - left + 1;
  const cropHeight = bottom - top + 1;

  // 258 ist die Breite eines HLF im Bild. Die Wurzel hält einen KdoW kleiner als ein HLF, aber noch erkennbar.
  const width = 54 * Math.sqrt(cropWidth / 258);
  const height = (width * cropHeight) / cropWidth;
  const layer = () => {
    const target = document.createElement('canvas');
    target.width = Math.ceil((width + CUTOUT_MARGIN * 2) * CUTOUT_RESOLUTION);
    target.height = Math.ceil((height + CUTOUT_MARGIN * 2) * CUTOUT_RESOLUTION);
    const context = target.getContext('2d')!;
    context.scale(CUTOUT_RESOLUTION, CUTOUT_RESOLUTION);
    context.imageSmoothingQuality = 'high';
    return { target, context };
  };
  const drawCar = (context: CanvasRenderingContext2D, dx = 0, dy = 0) =>
    context.drawImage(canvas, left, top, cropWidth, cropHeight, CUTOUT_MARGIN + dx, CUTOUT_MARGIN + dy, width, height);

  const edge = layer();
  for (let step = 0; step < 12; step += 1) {
    const angle = (step * Math.PI) / 6;
    drawCar(edge.context, Math.cos(angle) * 1.3, Math.sin(angle) * 1.3);
  }
  edge.context.globalCompositeOperation = 'source-in';
  edge.context.fillStyle = '#fff';
  edge.context.fillRect(0, 0, width + CUTOUT_MARGIN * 2, height + CUTOUT_MARGIN * 2);

  const result = layer();
  result.context.shadowColor = 'rgba(0, 0, 0, 0.7)';
  result.context.shadowBlur = 2 * CUTOUT_RESOLUTION;
  result.context.shadowOffsetY = CUTOUT_RESOLUTION;
  result.context.drawImage(edge.target, 0, 0, edge.target.width / CUTOUT_RESOLUTION, edge.target.height / CUTOUT_RESOLUTION);
  result.context.shadowColor = 'transparent';
  result.context.filter = 'brightness(1.12)';
  drawCar(result.context);

  return {
    image: result.target,
    width: result.target.width / CUTOUT_RESOLUTION,
    height: result.target.height / CUTOUT_RESOLUTION,
  };
}
