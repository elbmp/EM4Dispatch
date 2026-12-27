import { describe, expect, it } from 'vitest';
import { modBrand } from './mod-brand';

describe('Marke je Mod', () => {
  it.each(['ELBMP', 'AUBPlus'])('zeigt für %s Elbstadt', (modId) => {
    expect(modBrand(modId)).toEqual({ logo: './handbuch/bilder/logo.png', title: 'Hier Leitstelle Elbstadt' });
  });

  it.each([null, '', 'AUBMP', 'AUBMP_2', 'elbmp', 'WINTERBERG'])('lässt %s bei Auenburg', (modId) => {
    expect(modBrand(modId)).toEqual({ logo: './aublst.png', title: 'Hier Leitstelle Auenburg' });
  });
});
