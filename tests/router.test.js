import { describe, it, expect } from 'vitest';
import { matchRoute } from '../src/router.js';

const home = { name: 'home' };
const setup = { name: 'setup' };
const game = { name: 'game' };
const routes = [
  { pattern: '#/', screen: home },
  { pattern: '#/setup/:mode', screen: setup },
  { pattern: '#/game/:id', screen: game },
];

describe('matchRoute', () => {
  it('matches a static route', () => {
    expect(matchRoute(routes, '#/')).toEqual({ screen: home, params: {} });
  });

  it('treats an empty hash as home', () => {
    expect(matchRoute(routes, '')).toEqual({ screen: home, params: {} });
    expect(matchRoute(routes, '#')).toEqual({ screen: home, params: {} });
  });

  it('extracts parameters', () => {
    expect(matchRoute(routes, '#/game/abc-123')).toEqual({ screen: game, params: { id: 'abc-123' } });
    expect(matchRoute(routes, '#/setup/local')).toEqual({ screen: setup, params: { mode: 'local' } });
  });

  it('decodes parameters', () => {
    expect(matchRoute(routes, '#/game/a%20b').params.id).toBe('a b');
  });

  it('returns null when nothing matches', () => {
    expect(matchRoute(routes, '#/nope')).toBeNull();
    expect(matchRoute(routes, '#/game/1/extra')).toBeNull();
    expect(matchRoute(routes, '#/game/')).toBeNull();
  });
});
