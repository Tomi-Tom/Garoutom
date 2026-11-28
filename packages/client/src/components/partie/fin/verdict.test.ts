import type { LogEntry, PlayerView } from '@garoutom/engine';
import { describe, expect, it } from 'vitest';

import { estGagnant, verdictDuSiege } from './verdict.js';

const joueur = (seat: number, role: PlayerView['role']): PlayerView => ({
  seat,
  alive: true,
  role,
  canVote: true,
  isCaptain: false,
  isLover: false,
});

describe('le verdict du Chien-Loup (R111, D27)', () => {
  const chien = joueur(3, 'chienLoup');
  const rangeChezLesLoups: LogEntry[] = [{ day: 1, type: 'chienLoup', seat: 3, camp: 'loups' }];

  it('rangé chez les loups, il gagne avec la meute — sa carte reste la sienne, le journal dit son camp', () => {
    expect(estGagnant('loups', chien, rangeChezLesLoups)).toBe(true);
    expect(estGagnant('village', chien, rangeChezLesLoups)).toBe(false);
    expect(verdictDuSiege('village', [chien], 3, rangeChezLesLoups).verdict).toBe('PERDU');
  });

  it('rangé au village, ou sans journal, il gagne avec le village', () => {
    const auVillage: LogEntry[] = [{ day: 1, type: 'chienLoup', seat: 3, camp: 'village' }];
    expect(estGagnant('village', chien, auVillage)).toBe(true);
    expect(estGagnant('village', chien)).toBe(true);
  });

  it('le rangement d’un autre siège ne le concerne pas', () => {
    expect(estGagnant('village', chien, [{ day: 1, type: 'chienLoup', seat: 5, camp: 'loups' }])).toBe(true);
  });
});
