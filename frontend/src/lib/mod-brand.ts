// AUBPlus ist Elbstadt unter der alten ID, bis alle auf ELBMP umgestiegen sind.
const ELBSTADT_MODS = ['ELBMP', 'AUBPlus'];

export interface ModBrand {
  logo: string;
  title: string;
}

const AUENBURG: ModBrand = { logo: './aublst.png', title: 'Hier Leitstelle Auenburg' };
const ELBSTADT: ModBrand = { logo: './handbuch/bilder/logo.png', title: 'Hier Leitstelle Elbstadt' };

export function isElbstadt(modId: string | null): boolean {
  return modId !== null && ELBSTADT_MODS.includes(modId);
}

export function modBrand(modId: string | null): ModBrand {
  return isElbstadt(modId) ? ELBSTADT : AUENBURG;
}
