import { describe, it, expect } from 'vitest';
import { playerParts, matchLabel, shortOutcome } from '../../src/ui/labels.js';
import { COACHES, coachFor } from '../../src/coach/coaches.js';
import { BOT_LEVELS } from '../../src/bot/levels.js';

const bot = { mode: 'bot', botElo: 800, myColor: 'white', status: 'finished', result: '1-0', termination: 'checkmate' };
const coach = { ...bot, mode: 'coach', botElo: 1200 };
const local = { mode: 'local', botElo: null, myColor: null, status: 'finished', result: '0-1', termination: 'resign' };

describe('coaches', () => {
  it('has one coach for every bot level', () => {
    expect(COACHES.map((c) => c.elo)).toEqual(BOT_LEVELS.map((l) => l.elo));
    expect(coachFor(1200).name).toBe('서윤');
    expect(coachFor(999)).toBeNull();
  });
});

describe('playerParts', () => {
  it('uses the nickname for me and the coach name for the coach', () => {
    expect(playerParts(bot, 'white', '아처')).toEqual({ name: '아처', sub: '' });
    expect(playerParts(bot, 'black', '아처')).toEqual({ name: '봇', sub: '800' });
    expect(playerParts(coach, 'black', '아처')).toEqual({ name: '서윤', sub: '1200' });
    expect(playerParts(local, 'white', '아처')).toEqual({ name: '백', sub: '' });
  });
});

describe('matchLabel', () => {
  it('names the opponent first', () => {
    expect(matchLabel(bot, '아처')).toBe('봇 800 vs 아처');
    expect(matchLabel(coach, '아처')).toBe('서윤 vs 아처');
    expect(matchLabel(local, '아처')).toBe('백 vs 흑');
    expect(matchLabel({ mode: 'imported', myColor: null }, '아처')).toBe('가져온 게임');
  });
});

describe('shortOutcome', () => {
  it('reports the result from my side', () => {
    expect(shortOutcome(bot)).toEqual({ text: '승', tone: 'win' });
    expect(shortOutcome({ ...bot, myColor: 'black' })).toEqual({ text: '패', tone: 'loss' });
    expect(shortOutcome({ ...bot, result: '1/2-1/2', termination: 'stalemate' })).toEqual({ text: '무', tone: 'draw' });
    expect(shortOutcome({ ...bot, status: 'ongoing', result: '*' })).toEqual({ text: '진행 중', tone: 'muted' });
    expect(shortOutcome({ ...local, termination: 'abandoned', result: '*' })).toEqual({ text: '중단', tone: 'muted' });
    expect(shortOutcome(local)).toEqual({ text: '흑 승', tone: 'draw' });
  });
});
