import { describe, expect, it } from 'vitest';

import { corpsDuNom, miseDuCartouche } from './CarteRole.js';

/** Les boîtes des trois formats (CarteRole, FORMATS) : largeur de carte et boîte du nom. */
const GRANDE = { W: 300, nom: { y: 306, h: 36, fs: 28, fsLong: 24, lh: 36 } };
const PETITE = { W: 96, nom: { y: 66, h: 34, fs: 16, fsLong: 16, lh: 16 } };

describe('le mot du cartouche tient dans son cartouche', () => {
  it('un mot court garde le corps du format', () => {
    expect(miseDuCartouche('Village', 68, 20, 12)).toEqual({ lignes: ['Village'], corps: 12 });
  });

  it('un nom de camp long se coupe en deux lignes à une espace plutôt que de rapetisser à l’illisible', () => {
    const mise = miseDuCartouche('Forces de l’ordre', 68, 20, 12);
    expect(mise.lignes).toHaveLength(2);
    expect(mise.lignes.join(' ')).toBe('Forces de l’ordre');
    expect(mise.corps).toBeGreaterThanOrEqual(9);
    expect(mise.corps).toBeLessThanOrEqual(20 / 2);
  });

  it('un mot sans espace trop long rapetisse sur sa ligne', () => {
    const mise = miseDuCartouche('Hors-la-loi-de-la-plaine', 68, 20, 12);
    expect(mise.lignes).toEqual(['Hors-la-loi-de-la-plaine']);
    expect(mise.corps).toBeLessThan(12);
  });
});

describe('le nom de rôle ne se coupe jamais au milieu d’un mot', () => {
  it('un nom court garde le corps du format', () => {
    expect(corpsDuNom('Matelot', PETITE)).toBe(16);
    expect(corpsDuNom('la Voyante', GRANDE)).toBe(28);
  });

  it('un long mot rapetisse le corps sur la petite carte (« la Guérisseuse »), un mot fait de i et de l non', () => {
    expect(corpsDuNom('la Guérisseuse', PETITE)).toBeLessThan(16);
    expect(corpsDuNom('Villageois·e', PETITE)).toBe(16);
  });

  it('sur la grande carte, un nom de plus de seize lettres prend le corps long, et moins s’il le faut', () => {
    expect(corpsDuNom('le Montreur d’Ours', GRANDE)).toBe(24);
    expect(corpsDuNom('la Contrôleuse de gestion', GRANDE)).toBe(24);
    expect(corpsDuNom('la Contrôleuse de gestion et des audits internes', GRANDE)).toBeLessThan(24);
  });
});
