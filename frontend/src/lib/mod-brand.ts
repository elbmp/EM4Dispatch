// AUBPlus ist Elbstadt unter der alten ID, bis alle auf ELBMP umgestiegen sind.
const ELBSTADT_MODS = ['ELBMP', 'AUBPlus'];
const ELBSTADT_HOST = 'lst.elbmp.de';

export interface ModBrand {
  logo: string;
  title: string;
}

const AUENBURG: ModBrand = { logo: './aublst.png', title: 'Hier Leitstelle Auenburg' };
const ELBSTADT: ModBrand = { logo: './elbstadt.png', title: 'Hier Leitstelle Elbstadt' };

export function isElbstadt(modId: string | null): boolean {
  return modId !== null && ELBSTADT_MODS.includes(modId);
}

// Solange keine Sitzung den Mod nennt, entscheidet die Adresse.
export function modBrand(modId: string | null, host = location.hostname): ModBrand {
  return isElbstadt(modId) || (!modId && host === ELBSTADT_HOST) ? ELBSTADT : AUENBURG;
}
