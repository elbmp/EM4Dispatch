import type { EventCategory } from './classify';
import { Axe, Biohazard, Cross, Flame, MessageSquareText, TriangleAlert, Waves, type FontAwesomeIconDefinition } from './fontawesome-icons';

/** Symbole der Einsatzarten auf dem Alarmmonitor, im Balken und an der Nadel dieselben. */
export const CATEGORY_ICONS: Record<EventCategory, FontAwesomeIconDefinition> = {
  fire: Flame,
  hazard: Biohazard,
  water: Waves,
  thl: Axe,
  medical: Cross,
  info: MessageSquareText,
  other: TriangleAlert,
};
