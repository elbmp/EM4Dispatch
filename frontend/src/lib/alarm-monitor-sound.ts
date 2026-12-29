import { isElbstadt } from './mod-brand';

export type MonitorGongId = 'stuttgart' | 'hamburg' | 'soundxpro-fire-station';
export type MonitorVoiceId = 'konrad' | 'marvin' | 'thorsten';

export interface MonitorSoundSettings {
  gongEnabled: boolean;
  ttsEnabled: boolean;
  /** Ton und Rufname bei einer Sprechaufforderung. null: noch nicht gewählt, siehe monitorCallEnabled */
  callEnabled: boolean | null;
  gong: MonitorGongId;
  /** null, solange niemand gewählt hat: dann entscheidet die Mod, siehe monitorVoice */
  voice: MonitorVoiceId | null;
  volume: number;
}

export interface MonitorAnnouncementVehicle {
  gameVehicleId: string;
  displayName: string;
}

export const MONITOR_GONGS: ReadonlyArray<{ id: MonitorGongId; label: string; source: string }> = [
  {
    id: 'stuttgart',
    label: 'Gong Stuttgart',
    source: './sounds/monitor/gong-stuttgart.wav',
  },
  {
    id: 'hamburg',
    label: 'Gong Hamburg',
    source: './sounds/monitor/gong-hamburg.wav',
  },
  {
    id: 'soundxpro-fire-station',
    label: 'Feuerwehr-Gong',
    source: './sounds/monitor/feuerwehr-gong-soundxpro.mp3',
  },
];

// Rufnamen des AUBMP, für alle Stimmen aufgenommen.
const AUBMP_MONITOR_CALLSIGNS = [
  '1_DLK_1', '1_ELW_1', '1_GWAS_1', '1_HLF_1', '1_HLF_2', '1_KDOW_1', '1_KLAF_1', '1_RTW_A',
  '11_HLF_1', '11_TLF_1',
  '2_ELW_1', '2_HLF_1', '2_ITW_R', '2_KRAN_1', '2_NEF_A', '2_RTW_A', '2_RTW_Z', '2_RW_1',
  '2_TMF_1', '2_WLF_1',
  '3_DLK_1', '3_ELW_1', '3_GWW_1', '3_HLF_1', '3_RTW_A', '3_RTW_B', '3_TLF_1', '3_WLF_1',
  '31_GWL_1', '31_HLF_1',
  '4_ELW_1', '4_GWRH_1', '4_GWSAN_1', '4_HLF_1', '4_ITW_A', '4_KMB_1', '4_NEF_A', '4_NEF_K',
  '4_RTW_A', '4_RTW_B', '4_RTW_R', '4_WLF_1',
  '72_NEF_A', '72_RTW_A', '72_RTW_B', '74_NEF_A', '74_RTW_A', '74_RTW_B',
  'CHRISTOPH_82', 'CHRISTOPH_84', '0_KLB_1', '0_FLB_1',
];
// Nur Konrad und Thorsten (generiert). Für Marvin gibt es diese Aufnahmen nicht, eine fehlende Datei
// würde die Ansage beim ersten Submod-Fahrzeug abbrechen.
const SUBMOD_MONITOR_CALLSIGNS = [
  '5_NEF_A', '6_NEF_A', '7_NEF_A', '32_NEF_A', '34_NEF_A', '35_NEF_A', '36_NEF_A', '37_NEF_A', '5_ITW_A', '2_MLF_1', '2_WLF_K_1', '6_RTW_A', '6_RTW_B', '7_RTW_A', '7_RTW_B',
  // ab V0.1.7 zählt der Rettungsdienst der Submod mit Ziffern (R wird 9, Z wird 5)
  '1_RTW_1', '2_RTW_1', '2_RTW_5', '2_NEF_1', '2_ITW_9', '3_RTW_1', '3_RTW_2', '4_NEF_1', '4_RTW_1', '4_RTW_2', '4_RTW_9', '5_ITW_1', '5_NEF_1', '6_NEF_1', '6_RTW_1', '6_RTW_2', '7_NEF_1', '7_RTW_1', '7_RTW_2',
  '2_DLK_1', '3_TMF_1', '4_DLK_1', '4_ORGL_1',
  // nach V0.2.3.2 tragen die RD-Fahrzeuge der Wachen 2, 4 und 5 die Nummern 21, 41 und 42
  '41_NEF_1', '41_RTW_1', '41_RTW_2', '41_RTW_9', '21_NEF_1', '42_NEF_1', '42_ITW_1',
  // Elbstadt tauscht TLF, VLF und KEF zwischen den Wachen 2, 3 und 4
  '2_TLF_1', '4_VLF_1',
];
const THORSTEN_MONITOR_CALLSIGNS = ['1_GWSAN_1', 'VA99_PKW_1', 'VA99_KLF_1'];
// Elbstadt trägt OPTA-Rufnamen, die IDs teilt es sich mit der AUBMP. Deshalb zählt hier der Rufname.
const THORSTEN_OPTA_CALLSIGNS = [
  '01_10_01', '01_11_01', '01_33_01', '01_46_01', '01_46_02', '01_56_01', '01_89_01', '02_11_01', '02_24_01', '02_33_01',
  '02_46_01', '02_52_01', '02_65_01', '02_83_09', '03_11_01', '03_36_01', '03_46_01', '03_58_01', '03_65_01',
  '04_11_01', '04_33_01', '04_46_01', '04_49_01', '04_59_01', '04_65_01', '04_77_01', '11_24_01', '11_46_01',
  '31_46_01', '31_74_01', 'VAW_10', 'VAW_48',
  // Nummern ab V0.5.9
  '01_30_01', '01_48_01', '01_48_02', '01_96_01', '02_26_01', '02_30_01', '02_48_01', '02_67_01', '02_82_01', '02_84_01',
  '03_38_01', '03_48_01', '03_66_01', '03_77_01', '03_77_02', '04_30_01', '04_48_01', '04_59_02', '04_66_01', '04_82_02',
  '04_87_01', '11_26_01', '11_48_01', '31_48_01', '31_68_01', '49_83_01', '49_83_02', '64_82_01', '64_83_01', '64_83_02',
  '64_83_09', '93_19_01', '93_41_01', '97_08_01', '99_04_01',
];

// Vorab aufgenommene Fahrzeugansagen. Konrad ist die ElevenLabs-Stimme Konrad Fichte
// aus scripts/generate-monitor-tts.py (mp3), Marvin eine eigene Aufnahme (m4a).
// Thorsten kommt aus demselben Skript und spricht die Rufnamen von Elbstadt nach OPTA.
export const MONITOR_VOICES: ReadonlyArray<{
  id: MonitorVoiceId;
  label: string;
  root: string;
  extension: string;
  /** Ansage „Sprechaufforderung für“ vor dem Rufnamen, hat bisher nur Thorsten */
  callIntro?: string;
  callsigns: ReadonlySet<string>;
}> = [
  {
    id: 'konrad',
    label: 'Stimme Konrad',
    root: './sounds/monitor/tts-konrad',
    extension: 'mp3',
    callsigns: new Set([...AUBMP_MONITOR_CALLSIGNS, ...SUBMOD_MONITOR_CALLSIGNS]),
  },
  {
    id: 'marvin',
    label: 'Stimme Marvin',
    root: './sounds/monitor/tts-marvin',
    extension: 'm4a',
    callsigns: new Set(AUBMP_MONITOR_CALLSIGNS),
  },
  {
    id: 'thorsten',
    label: 'Stimme Thorsten',
    root: './sounds/monitor/tts-thorsten',
    extension: 'mp3',
    callIntro: './sounds/monitor/tts-thorsten/call.mp3',
    callsigns: new Set([...AUBMP_MONITOR_CALLSIGNS, ...SUBMOD_MONITOR_CALLSIGNS, ...THORSTEN_MONITOR_CALLSIGNS, ...THORSTEN_OPTA_CALLSIGNS]),
  },
];

export const DEFAULT_MONITOR_SOUND_SETTINGS: MonitorSoundSettings = {
  gongEnabled: true,
  ttsEnabled: false,
  callEnabled: null,
  gong: 'stuttgart',
  voice: null,
  volume: 0.7,
};

const CALL_TONE = './sounds/monitor/sprechaufforderung.wav';
const SETTINGS_KEY = 'alarmMonitorSound';
const SETTINGS_VERSION = 3;


let activeAudio: HTMLAudioElement | null = null;
let finishActiveAudio: ((played: boolean) => void) | null = null;
let playbackToken = 0;
let playing: Promise<void> = Promise.resolve();

function clampVolume(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.min(1, Math.max(0, parsed)) : DEFAULT_MONITOR_SOUND_SETTINGS.volume;
}

function isGong(value: unknown): value is MonitorGongId {
  return MONITOR_GONGS.some((gong) => gong.id === value);
}

function isVoice(value: unknown): value is MonitorVoiceId {
  return MONITOR_VOICES.some((voice) => voice.id === value);
}

/** Die gewählte Stimme, ohne Wahl Thorsten in Elbstadt und Konrad überall sonst. */
export function monitorVoice(settings: MonitorSoundSettings, modId: string | null): MonitorVoiceId {
  return settings.voice ?? (isElbstadt(modId) ? 'thorsten' : 'konrad');
}

/** Ohne eigene Wahl meldet nur Elbstadt die Sprechaufforderung, andere Mods bleiben wie gewohnt still. */
export function monitorCallEnabled(settings: MonitorSoundSettings, modId: string | null): boolean {
  return settings.callEnabled ?? isElbstadt(modId);
}

function voiceById(id: MonitorVoiceId) {
  return MONITOR_VOICES.find((voice) => voice.id === id) ?? MONITOR_VOICES[0];
}

export function loadMonitorSoundSettings(storage: Pick<Storage, 'getItem'> = localStorage): MonitorSoundSettings {
  try {
    const raw = storage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_MONITOR_SOUND_SETTINGS };
    const saved = JSON.parse(raw) as Partial<MonitorSoundSettings> & { version?: number };
    const version = saved.version ?? 0;
    const savedGong = version >= 2 && isGong(saved.gong)
      ? saved.gong
      : DEFAULT_MONITOR_SOUND_SETTINGS.gong;
    // Bis Version 2 wurde der Standard Konrad mitgespeichert, auch wenn ihn niemand gewählt hatte.
    const chosenVoice = isVoice(saved.voice) && (version >= 3 || saved.voice !== 'konrad');
    return {
      gongEnabled: saved.gongEnabled !== false,
      ttsEnabled: saved.ttsEnabled === true,
      callEnabled: typeof saved.callEnabled === 'boolean' ? saved.callEnabled : null,
      gong: savedGong,
      voice: chosenVoice ? saved.voice! : null,
      volume: clampVolume(saved.volume),
    };
  } catch {
    return { ...DEFAULT_MONITOR_SOUND_SETTINGS };
  }
}

export function saveMonitorSoundSettings(
  settings: MonitorSoundSettings,
  storage: Pick<Storage, 'setItem'> = localStorage,
): void {
  storage.setItem(
    SETTINGS_KEY,
    JSON.stringify({ ...settings, volume: clampVolume(settings.volume), version: SETTINGS_VERSION }),
  );
}

export function monitorVehicleSpeechSources(gameVehicleId: string, voiceId: MonitorVoiceId = 'konrad', displayName = ''): string[] {
  const voice = voiceById(voiceId);
  const identifier = [displayName, gameVehicleId]
    .map((name) => name.trim().toLocaleUpperCase('de').replace(/[-/ ]/g, '_'))
    .find((name) => voice.callsigns.has(name));
  if (!identifier) return [];
  return [`${voice.root}/callsigns/${identifier.toLocaleLowerCase('de')}.${voice.extension}`];
}

export function monitorAnnouncementSources(vehicles: MonitorAnnouncementVehicle[], voiceId: MonitorVoiceId = 'konrad'): string[] {
  const vehicleSources = vehicles
    .map((vehicle) => monitorVehicleSpeechSources(vehicle.gameVehicleId, voiceId, vehicle.displayName))
    .filter((sources) => sources.length > 0);
  if (!vehicleSources.length) return [];

  const voice = voiceById(voiceId);
  const result = [`${voice.root}/intro.${voice.extension}`];
  vehicleSources.forEach((sources) => result.push(...sources));
  return result;
}

function playSource(source: string, volume: number, token: number): Promise<boolean> {
  if (token !== playbackToken || typeof Audio === 'undefined') return Promise.resolve(false);

  return new Promise((resolve) => {
    const audio = new Audio(source);
    let finished = false;
    const finish = (played: boolean) => {
      if (finished) return;
      finished = true;
      audio.removeEventListener('ended', ended);
      audio.removeEventListener('error', failed);
      if (activeAudio === audio) activeAudio = null;
      if (finishActiveAudio === finish) finishActiveAudio = null;
      resolve(played);
    };
    const ended = () => finish(true);
    const failed = () => finish(false);

    audio.preload = 'auto';
    audio.volume = clampVolume(volume);
    audio.addEventListener('ended', ended, { once: true });
    audio.addEventListener('error', failed, { once: true });
    activeAudio = audio;
    finishActiveAudio = finish;
    void audio.play().catch(failed);
  });
}

async function playSources(sources: string[], volume: number, token: number): Promise<void> {
  for (const source of sources) {
    if (token !== playbackToken) return;
    if (!(await playSource(source, volume, token))) return;
  }
}

export function stopMonitorAlarm(): void {
  playbackToken += 1;
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.currentTime = 0;
    activeAudio = null;
  }
  finishActiveAudio?.(false);
  finishActiveAudio = null;
}

export function playMonitorAlarm(
  vehicles: MonitorAnnouncementVehicle[],
  settings: MonitorSoundSettings,
  modId: string | null,
): boolean {
  stopMonitorAlarm();
  const token = playbackToken;
  const gongSource = settings.gongEnabled
    ? MONITOR_GONGS.find((gong) => gong.id === settings.gong)?.source
    : undefined;
  const speechSources = settings.ttsEnabled ? monitorAnnouncementSources(vehicles, monitorVoice(settings, modId)) : [];
  const sources = [...(gongSource ? [gongSource] : []), ...speechSources];
  if (settings.volume <= 0 || !sources.length) return false;
  playing = playSources(sources, settings.volume, token);
  return true;
}

/** Sprechaufforderung: Ton und Rufname. Läuft gerade ein Alarm, wartet sie auf dessen Ende. */
export function playMonitorCall(
  vehicle: MonitorAnnouncementVehicle,
  settings: MonitorSoundSettings,
  modId: string | null,
): boolean {
  if (settings.volume <= 0 || !monitorCallEnabled(settings, modId)) return false;
  const voice = voiceById(monitorVoice(settings, modId));
  const callsign = monitorVehicleSpeechSources(vehicle.gameVehicleId, voice.id, vehicle.displayName);
  const sources = [CALL_TONE, ...(callsign.length && voice.callIntro ? [voice.callIntro] : []), ...callsign];
  const token = playbackToken;
  playing = playing.then(() => playSources(sources, settings.volume, token));
  return true;
}

export function testMonitorAlarm(settings: MonitorSoundSettings, modId: string | null): boolean {
  return playMonitorAlarm(
    [
      { gameVehicleId: '1_HLF_1', displayName: isElbstadt(modId) ? '01/48-01' : '1-HLF-1' },
      isElbstadt(modId)
        ? { gameVehicleId: '1_RTW_1', displayName: '01/83-01' }
        : { gameVehicleId: '1_RTW_A', displayName: '1-RTW-A' },
    ],
    settings,
    modId,
  );
}
