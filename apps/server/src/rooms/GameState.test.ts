import { describe, expect, it } from 'vitest';
import { GamePhase } from '@drawing-party/constants';
import { GameState } from './schema/GameState';
import { PlayerState } from './schema/PlayerState';

describe('GameState', () => {
  it('初始阶段为 WAITING，玩家为空', () => {
    const state = new GameState();
    expect(state.phase).toBe(GamePhase.WAITING);
    expect(state.players.size).toBe(0);
    expect(state.serverVersion).toBe(0);
  });

  it('可加入玩家并维护房主', () => {
    const state = new GameState();
    const player = new PlayerState();
    player.id = 'p1';
    player.nickname = '玩家一';
    player.isHost = true;
    state.hostId = 'p1';
    state.players.set('p1', player);
    state.serverVersion += 1;

    expect(state.players.size).toBe(1);
    expect(state.hostId).toBe('p1');
    expect(state.serverVersion).toBe(1);
    expect(state.players.has('p1')).toBe(true);
  });
});
