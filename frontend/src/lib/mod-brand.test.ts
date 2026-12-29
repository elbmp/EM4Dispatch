import { describe, expect, it } from 'vitest';
import { modBrand } from './mod-brand';

describe('Marke je Mod', () => {
  it.each(['ELBMP', 'AUBPlus'])('zeigt für %s Elbstadt', (modId) => {
    expect(modBrand(modId)).toEqual({ logo: './elbstadt.png', title: 'Hier Leitstelle Elbstadt' });
  });

  it.each([null, '', 'AUBMP', 'AUBMP_2', 'elbmp', 'WINTERBERG'])('lässt %s bei Auenburg', (modId) => {
    expect(modBrand(modId)).toEqual({ logo: './aublst.png', title: 'Hier Leitstelle Auenburg' });
  });

  it('zeigt über lst.elbmp.de Elbstadt, bis eine Sitzung einen anderen Mod nennt', () => {
    expect(modBrand(null, 'lst.elbmp.de').logo).toBe('./elbstadt.png');
    expect(modBrand('', 'lst.elbmp.de').logo).toBe('./elbstadt.png');
    expect(modBrand('AUBMP', 'lst.elbmp.de').logo).toBe('./aublst.png');
    expect(modBrand(null, 'game.aublst.de').logo).toBe('./aublst.png');
  });
});
