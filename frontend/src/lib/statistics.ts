import { MONITOR_STATES } from './alarm-monitor';
import { eventCategory, isActionUnit, isHiddenUnit, type EventCategory } from './classify';
import type { MapBounds, SessionStatisticsResponse } from './types';

export interface StatisticValue {
  key: string;
  label: string;
  value: number;
  color: string;
}

export interface TimelineValue {
  label: string;
  value: number;
}

export interface VehicleUtilizationValue extends StatisticValue {
  unavailable: number;
}

export interface AlarmLevelValue extends StatisticValue {
  durationMs: number;
}

export interface SessionStatisticsModel {
  token: string;
  createdAt: Date;
  generatedAt: Date;
  durationMs: number;
  eventCount: number;
  completedCount: number;
  dispatchCount: number;
  logCount: number;
  averageEventDurationMs: number | null;
  peakLabel: string;
  peakCount: number;
  categories: StatisticValue[];
  statuses: StatisticValue[];
  sources: StatisticValue[];
  timeline: TimelineValue[];
  vehicles: StatisticValue[];
  vehicleUtilization: VehicleUtilizationValue[];
  alarmLevels: AlarmLevelValue[];
  heatmapPoints: Array<{ x: number; y: number }>;
  mapBounds: MapBounds;
}

export const CATEGORY_META: Record<EventCategory, { label: string; color: string }> = {
  fire: { label: 'Brand', color: 'var(--cat-fire, #e8524a)' },
  hazard: { label: 'Gefahrgut', color: 'var(--cat-hazard, #f0a03c)' },
  water: { label: 'Wasser', color: 'var(--cat-water, #2aa6b7)' },
  thl: { label: 'Hilfeleistung', color: 'var(--cat-thl, #4c8dff)' },
  medical: { label: 'Medizin', color: 'var(--cat-medical, #2ec98e)' },
  info: { label: 'Info', color: 'var(--cat-info, #7c8ea3)' },
  other: { label: 'Sonstige', color: '#9a9da4' },
};

function parseDate(value: string): Date {
  const parsed = new Date(value.replace(' ', 'T'));
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

function countValues<T extends string>(values: T[]): Map<T, number> {
  const counts = new Map<T, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return counts;
}

function timelineFor(data: SessionStatisticsResponse, start: Date, end: Date): TimelineValue[] {
  const duration = Math.max(1, end.getTime() - start.getTime());
  const minute = 60_000;
  const bucketSizes = [5, 15, 30, 60, 120, 240, 480, 720, 1440, 2880, 10_080, 43_200].map((minutes) => minutes * minute);
  const bucketMs = bucketSizes.find((size) => Math.ceil(duration / size) <= 12) ?? duration;
  const bucketCount = Math.min(12, Math.max(1, Math.ceil(duration / bucketMs)));
  const values = Array.from({ length: bucketCount }, () => 0);

  for (const event of data.events) {
    const time = parseDate(event.created_at).getTime();
    const index = Math.min(bucketCount - 1, Math.max(0, Math.floor((time - start.getTime()) / bucketMs)));
    values[index] += 1;
  }

  const showDate = duration >= 86_400_000;
  return values.map((value, index) => {
    const date = new Date(start.getTime() + index * bucketMs);
    const label = showDate
      ? date.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })
      : date.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    return { label, value };
  });
}

// Anteil der Spieldauer, in der eine Alarmstufe galt. Leer, wenn der Mod keine meldet.
function alarmLevelsFor(data: SessionStatisticsResponse, start: number, end: number): AlarmLevelValue[] {
  const rows = data.alarm_levels;
  if (!rows) return [];
  return MONITOR_STATES.filter((state) => state.tone !== 'traffic').map((state) => {
    let since: number | null = null;
    let durationMs = 0;
    for (const row of rows) {
      if (row.level !== state.id) continue;
      const time = Math.min(end, Math.max(start, parseDate(row.created_at).getTime()));
      if (since !== null) durationMs += time - since;
      since = Number(row.active) ? time : null;
    }
    if (since !== null) durationMs += end - since;
    return {
      key: state.id,
      label: state.label,
      value: Math.round(durationMs / Math.max(1, end - start) * 100),
      durationMs,
      color: state.tone === 'critical' ? 'var(--cat-fire, #e8524a)' : 'var(--cat-hazard, #f0a03c)',
    };
  });
}

export function buildSessionStatistics(data: SessionStatisticsResponse): SessionStatisticsModel {
  const createdAt = parseDate(data.session.created_at);
  const generatedAt = parseDate(data.session.generated_at);
  const categoryCounts = countValues(data.events.map((event) => eventCategory(event.name)));
  const statusCounts = countValues(data.events.map((event) => event.status));
  const sourceCounts = countValues(data.events.map((event) => event.created_by));
  const vehicleCounts = new Map<string, { label: string; value: number }>();

  for (const dispatch of data.dispatches) {
    // Pooled and action units can be alarmed any number of times, so they would always top the ranking.
    if (isHiddenUnit(dispatch) || isActionUnit(dispatch)) continue;
    const key = dispatch.game_vehicle_id || dispatch.vehicle_name;
    const current = vehicleCounts.get(key);
    vehicleCounts.set(key, {
      label: dispatch.vehicle_name || dispatch.game_vehicle_id || 'Unbekannt',
      value: (current?.value ?? 0) + 1,
    });
  }

  const completedDurations = data.events
    .filter((event) => event.status === 'completed')
    .map((event) => parseDate(event.updated_at).getTime() - parseDate(event.created_at).getTime())
    .filter((duration) => duration >= 0);
  const timeline = timelineFor(data, createdAt, generatedAt);
  const peak = timeline.reduce((best, item) => item.value > best.value ? item : best, timeline[0] ?? { label: '–', value: 0 });
  const sessionDuration = Math.max(1, generatedAt.getTime() - createdAt.getTime());
  const statusByVehicle = new Map<string, { label: string; entries: Array<{ status: number; time: number }> }>();
  for (const row of data.status_history ?? []) {
    const key = row.game_vehicle_id || row.vehicle_name || 'Unbekannt';
    const entry = statusByVehicle.get(key) ?? { label: row.vehicle_name || key, entries: [] };
    if (row.vehicle_name) entry.label = row.vehicle_name;
    entry.entries.push({ status: Number(row.status), time: parseDate(row.created_at).getTime() });
    statusByVehicle.set(key, entry);
  }

  const vehicleUtilization = [...statusByVehicle.entries()].flatMap(([key, entry]) => {
    let effectiveStatus: number | null = null;
    let intervalStart: number | null = null;
    let busyMs = 0;
    let unavailableMs = 0;

    const finishInterval = (end: number): void => {
      if (effectiveStatus === null || intervalStart === null || end <= intervalStart) return;
      const duration = end - intervalStart;
      if ([3, 4, 7, 8].includes(effectiveStatus)) busyMs += duration;
      else if (effectiveStatus === 6) unavailableMs += duration;
    };

    for (const statusEntry of entry.entries.sort((a, b) => a.time - b.time)) {
      if (![1, 2, 3, 4, 6, 7, 8].includes(statusEntry.status)) continue;
      if (statusEntry.time > generatedAt.getTime()) break;
      const time = Math.max(createdAt.getTime(), statusEntry.time);
      finishInterval(time);
      effectiveStatus = statusEntry.status;
      intervalStart = time;
    }
    finishInterval(generatedAt.getTime());

    if (busyMs === 0 && unavailableMs === 0) return [];
    const busyPercent = Math.min(100, Math.round(busyMs / sessionDuration * 100));
    const unavailablePercent = Math.min(100 - busyPercent, Math.round(unavailableMs / sessionDuration * 100));
    return [{
      key,
      label: entry.label,
      value: busyPercent,
      unavailable: unavailablePercent,
      color: 'var(--cat-water, #2aa6b7)',
    }];
  }).sort((a, b) => b.value - a.value || b.unavailable - a.unavailable || a.label.localeCompare(b.label, 'de', { numeric: true })).slice(0, 8);

  return {
    token: data.session.token,
    createdAt,
    generatedAt,
    durationMs: Math.max(0, generatedAt.getTime() - createdAt.getTime()),
    eventCount: data.events.length,
    completedCount: statusCounts.get('completed') ?? 0,
    dispatchCount: data.dispatches.length,
    logCount: Number(data.log_count) || 0,
    averageEventDurationMs: completedDurations.length
      ? completedDurations.reduce((sum, duration) => sum + duration, 0) / completedDurations.length
      : null,
    peakLabel: peak.label,
    peakCount: peak.value,
    categories: (Object.keys(CATEGORY_META) as EventCategory[]).map((key) => ({
      key,
      label: CATEGORY_META[key].label,
      value: categoryCounts.get(key) ?? 0,
      color: CATEGORY_META[key].color,
    })),
    statuses: [
      { key: 'completed', label: 'Abgeschlossen', value: statusCounts.get('completed') ?? 0, color: 'var(--cat-medical, #2ec98e)' },
      { key: 'active', label: 'Laufend', value: statusCounts.get('active') ?? 0, color: 'var(--cat-hazard, #f0a03c)' },
      { key: 'canceled', label: 'Abgebrochen', value: statusCounts.get('canceled') ?? 0, color: 'var(--cat-fire, #e8524a)' },
    ],
    sources: [
      { key: 'game', label: 'Aus EM4', value: sourceCounts.get('game') ?? 0, color: '#9a9da4' },
      { key: 'frontend', label: 'Leitstelle', value: sourceCounts.get('frontend') ?? 0, color: 'var(--cat-thl, #4c8dff)' },
    ],
    timeline,
    vehicles: [...vehicleCounts.entries()]
      .map(([key, value]) => ({ key, ...value, color: 'var(--cat-thl, #4c8dff)' }))
      .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, 'de', { numeric: true }))
      .slice(0, 8),
    vehicleUtilization,
    alarmLevels: alarmLevelsFor(data, createdAt.getTime(), generatedAt.getTime()),
    heatmapPoints: data.events
      .map((event) => ({ x: Number(event.x), y: Number(event.y) }))
      .filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y)),
    mapBounds: data.session.map_bounds ?? { min_x: 0, min_y: 0, max_x: 1000, max_y: 1000 },
  };
}

export function formatStatisticDuration(milliseconds: number | null): string {
  if (milliseconds === null) return '–';
  const totalMinutes = Math.max(0, Math.round(milliseconds / 60_000));
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  if (days) return `${days} T ${hours} Std.`;
  if (hours) return `${hours} Std. ${minutes} Min.`;
  return `${minutes} Min.`;
}

const isElbstadtLook = (): boolean => document.documentElement.dataset.brand === 'elbstadt';

// Das Bild für Elbstadt nimmt die Farben der Ansicht, auch im hellen Modus. Alle anderen behalten die festen Werte.
function themed(name: string, fallback: string): string {
  return (isElbstadtLook() && getComputedStyle(document.documentElement).getPropertyValue(name).trim()) || fallback;
}

// Ein Canvas versteht var() nicht.
export function paint(color: string): string {
  const match = /^var\((--[\w-]+), (.+)\)$/.exec(color);
  return match ? themed(match[1], match[2]) : color;
}

const EXPORT_COLORS = {
  bg: ['--bg', '#101113'],
  tile: ['--panel', '#151619'],
  metric: ['--panel', '#17181b'],
  line: ['--panel', '#34373c'],
  text: ['--text', '#e9eaec'],
  label: ['--text', '#b9bcc2'],
  dim: ['--text-dim', '#9a9da4'],
  track: ['--border', '#27292d'],
  unavailable: ['--border-strong', '#697281'],
  bar: ['--cat-thl', '#4c8dff'],
  foot: ['--text-dim', '#71747b'],
} as const;
const ink = (key: keyof typeof EXPORT_COLORS): string => themed(EXPORT_COLORS[key][0], EXPORT_COLORS[key][1]);
const exportFont = (): string => themed('--font', 'system-ui, sans-serif');

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius = 8): void {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  ctx.fill();
  ctx.stroke();
}

function drawSection(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, title: string): void {
  ctx.fillStyle = ink('tile');
  ctx.strokeStyle = ink('line');
  ctx.lineWidth = 1;
  roundedRect(ctx, x, y, width, height);
  ctx.fillStyle = ink('text');
  ctx.font = `600 22px ${exportFont()}`;
  ctx.fillText(title, x + 24, y + 36);
}

function drawHorizontalBars(
  ctx: CanvasRenderingContext2D,
  values: StatisticValue[],
  x: number,
  y: number,
  width: number,
  rowHeight: number,
): void {
  const max = Math.max(1, ...values.map((item) => item.value));
  values.forEach((item, index) => {
    const rowY = y + index * rowHeight;
    ctx.fillStyle = ink('label');
    ctx.font = `18px ${exportFont()}`;
    ctx.fillText(item.label, x, rowY + 17);
    ctx.fillStyle = ink('track');
    ctx.fillRect(x + 190, rowY, width - 235, 20);
    ctx.fillStyle = paint(item.color);
    ctx.fillRect(x + 190, rowY, (width - 235) * (item.value / max), 20);
    ctx.fillStyle = ink('text');
    ctx.textAlign = 'right';
    ctx.fillText(String(item.value), x + width, rowY + 17);
    ctx.textAlign = 'left';
  });
}

function drawVehicleUtilizationBars(
  ctx: CanvasRenderingContext2D,
  values: VehicleUtilizationValue[],
  x: number,
  y: number,
  width: number,
  rowHeight: number,
): void {
  values.forEach((item, index) => {
    const rowY = y + index * rowHeight;
    const trackX = x + 190;
    const trackWidth = width - 275;
    ctx.fillStyle = ink('label');
    ctx.font = `18px ${exportFont()}`;
    ctx.fillText(item.label, x, rowY + 17);
    ctx.fillStyle = ink('track');
    ctx.fillRect(trackX, rowY, trackWidth, 20);
    ctx.fillStyle = paint(item.color);
    ctx.fillRect(trackX, rowY, trackWidth * (item.value / 100), 20);
    ctx.fillStyle = ink('unavailable');
    ctx.fillRect(trackX + trackWidth * (item.value / 100), rowY, trackWidth * (item.unavailable / 100), 20);
    ctx.fillStyle = ink('text');
    ctx.textAlign = 'right';
    ctx.fillText(`${item.value}% / ${item.unavailable}%`, x + width, rowY + 17);
    ctx.textAlign = 'left';
  });
}

function drawTimeline(ctx: CanvasRenderingContext2D, values: TimelineValue[], x: number, y: number, width: number, height: number): void {
  const max = Math.max(1, ...values.map((item) => item.value));
  const gap = 10;
  const barWidth = Math.max(8, (width - gap * Math.max(0, values.length - 1)) / Math.max(1, values.length));
  values.forEach((item, index) => {
    const barHeight = (height - 38) * (item.value / max);
    const barX = x + index * (barWidth + gap);
    const barTop = y + height - 38 - barHeight;
    ctx.fillStyle = ink('track');
    ctx.fillRect(barX, y, barWidth, height - 38);
    ctx.fillStyle = ink('bar');
    ctx.fillRect(barX, barTop, barWidth, barHeight);
    ctx.fillStyle = ink('dim');
    ctx.font = `14px ${exportFont()}`;
    ctx.textAlign = 'center';
    ctx.fillText(item.label, barX + barWidth / 2, y + height - 12);
    if (item.value) {
      // Steht die Zahl im Balken, bleibt sie auch im hellen Bild hell.
      ctx.fillStyle = barTop - 10 < y + 16 ? '#e9eaec' : ink('text');
      ctx.fillText(String(item.value), barX + barWidth / 2, Math.max(y + 16, barTop - 10));
    }
  });
  ctx.textAlign = 'left';
}

export async function exportSessionStatisticsPng(model: SessionStatisticsModel): Promise<void> {
  const categoryRowHeight = model.categories.length > 1
    ? Math.max(24, Math.min(56, 235 / (model.categories.length - 1)))
    : 56;
  const frequentVehicleRows = Math.min(5, model.vehicles.length);
  const frequentVehicleHeight = Math.max(150, 88 + Math.max(0, frequentVehicleRows - 1) * 28);
  // Drei weitere Kacheln für die Alarmstufen schieben alles darunter eine Reihe tiefer.
  const shift = model.alarmLevels.length ? 116 : 0;
  const frequentVehicleY = 1098;
  const footerY = frequentVehicleY + frequentVehicleHeight + 52;

  const canvas = document.createElement('canvas');
  canvas.width = 1600;
  canvas.height = footerY + 40 + shift;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('PNG konnte nicht erstellt werden');

  ctx.fillStyle = ink('bg');
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = ink('text');
  ctx.font = `700 42px ${exportFont()}`;
  ctx.fillText('Session-Statistik', 64, 72);
  ctx.fillStyle = ink('dim');
  ctx.font = `20px ${exportFont()}`;
  ctx.fillText(`Sitzung ${model.token} · ${model.createdAt.toLocaleString('de-DE')} bis ${model.generatedAt.toLocaleString('de-DE')}`, 64, 108);

  const metrics = [
    ['Einsätze', model.eventCount],
    ['Abgeschlossen', model.completedCount],
    ['Alarmierungen', model.dispatchCount],
    ['Funkmeldungen', model.logCount],
    ['Ø Einsatzdauer', formatStatisticDuration(model.averageEventDurationMs)],
    ['Spitzenzeit', `${model.peakLabel} · ${model.peakCount}`],
    ...model.alarmLevels.map((item) => [item.label, `${item.value} % der Spieldauer`] as const),
  ] as const;
  metrics.forEach(([label, value], index) => {
    const x = 64 + (index % 3) * 498;
    const y = 142 + Math.floor(index / 3) * 116;
    ctx.fillStyle = ink('metric');
    ctx.strokeStyle = ink('line');
    roundedRect(ctx, x, y, 470, 92);
    ctx.fillStyle = ink('dim');
    ctx.font = `18px ${exportFont()}`;
    ctx.fillText(label, x + 22, y + 30);
    ctx.fillStyle = ink('text');
    ctx.font = `700 30px ${exportFont()}`;
    ctx.fillText(String(value), x + 22, y + 70);
  });

  ctx.translate(0, shift);
  drawSection(ctx, 64, 390, 710, 318, 'Einsätze je Kategorie');
  drawHorizontalBars(ctx, model.categories, 88, 448, 660, categoryRowHeight);
  drawSection(ctx, 802, 390, 734, 318, 'Einsätze im Verlauf');
  drawTimeline(ctx, model.timeline, 830, 450, 678, 230);

  drawSection(ctx, 64, 738, 710, 330, 'Fahrzeugauslastung in Prozent');
  ctx.fillStyle = ink('dim');
  ctx.font = `15px ${exportFont()}`;
  ctx.fillText('Im Einsatz / nicht verfügbar', 88, 797);
  drawVehicleUtilizationBars(ctx, model.vehicleUtilization.slice(0, 6), 88, 810, 660, 42);
  drawSection(ctx, 802, 738, 734, 330, 'Session');
  drawHorizontalBars(ctx, model.statuses, 830, 800, 650, 46);
  drawHorizontalBars(ctx, model.sources, 830, 950, 650, 46);
  ctx.fillStyle = ink('dim');
  ctx.font = `18px ${exportFont()}`;
  ctx.fillText(`Dauer: ${formatStatisticDuration(model.durationMs)} · Spitzenzeit: ${model.peakLabel} (${model.peakCount})`, 830, 1045);

  drawSection(ctx, 64, frequentVehicleY, 1472, frequentVehicleHeight, 'Häufig alarmierte Fahrzeuge');
  drawHorizontalBars(ctx, model.vehicles.slice(0, 5), 88, 1154, 1400, 28);

  ctx.fillStyle = ink('foot');
  ctx.font = `16px ${exportFont()}`;
  ctx.textAlign = 'right';
  ctx.fillText(`Erstellt mit ${isElbstadtLook() ? location.host : 'aublst.hypax.wtf/frontend'}`, 1536, footerY);
  ctx.textAlign = 'left';

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((value) => value ? resolve(value) : reject(new Error('PNG konnte nicht erstellt werden')), 'image/png');
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `aublst-session-${model.token}-statistik.png`;
  link.click();
  URL.revokeObjectURL(url);
}
