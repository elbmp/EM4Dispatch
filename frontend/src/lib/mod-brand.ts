// AUBPlus ist Elbstadt unter der alten ID, bis alle auf ELBMP umgestiegen sind.
const ELBSTADT_MODS = ['ELBMP', 'AUBPlus'];
const ELBSTADT_HOST = 'lst.elbmp.de';

export interface ModBrand {
  logo: string;
  /** Zeichen für die Kopfleiste. */
  mark: string;
  /** Name in der Kopfzeile, der zweite Teil steht dünner. */
  name: [string, string];
  title: string;
}

const STANDARD: ModBrand = { logo: './em4dispatch.png', mark: './em4dispatch.png', name: ['EM4', 'Dispatch'], title: 'Hier Leitstelle Auenburg' };
const ELBSTADT: ModBrand = { logo: './elbstadt.png', mark: './elbstadt-weiss.svg', name: ['Elbstadt', '112'], title: 'Hier Leitstelle Elbstadt' };

export function isElbstadt(modId: string | null): boolean {
  return modId !== null && ELBSTADT_MODS.includes(modId);
}

// Solange keine Sitzung den Mod nennt, entscheidet die Adresse.
export function usesElbstadtLook(modId: string | null, host = location.hostname): boolean {
  return isElbstadt(modId) || (!modId && host === ELBSTADT_HOST);
}

export function modBrand(modId: string | null, host = location.hostname): ModBrand {
  return usesElbstadtLook(modId, host) ? ELBSTADT : STANDARD;
}
