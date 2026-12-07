import { describe, expect, it } from 'vitest';
import { ErrorCode, GamePhase } from '@drawing-party/constants';
import {
  checkCanStart,
  findOfflineDuplicates,
  pickNextHost,
  type RoomRulePlayer,
} from './room-rules';

const readyPlayer = (id: string, overrides: Partial<RoomRulePlayer> = {}): RoomRulePlayer => ({
  id,
  online: true,
  isHost: false,
  ready: true,
  ...overrides,
});

describe('checkCanStart', () => {
  it('人数与准备都满足时允许开始', () => {
    const result = checkCanStart({
      phase: GamePhase.WAITING,
      minPlayers: 2,
      players: [readyPlayer('a', { isHost: true }), readyPlayer('b')],
    });
    expect(result).toEqual({ ok: true });
  });

  it('非等待阶段拒绝开始', () => {
    const result = checkCanStart({
      phase: GamePhase.DRAWING,
      minPlayers: 2,
      players: [readyPlayer('a'), readyPlayer('b')],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe(ErrorCode.INVALID_PHASE);
    }
  });

  it('在线人数不足时拒绝开始', () => {
    const result = checkCanStart({
      phase: GamePhase.WAITING,
      minPlayers: 3,
      players: [readyPlayer('a'), readyPlayer('b')],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe(ErrorCode.NOT_ENOUGH_PLAYERS);
    }
  });

  it('离线玩家不计入人数，但仍会阻止开始', () => {
    const result = checkCanStart({
      phase: GamePhase.WAITING,
      minPlayers: 2,
      players: [readyPlayer('a'), readyPlayer('b', { online: false })],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe(ErrorCode.NOT_ENOUGH_PLAYERS);
    }
  });

  it('有玩家未准备时拒绝开始', () => {
    const result = checkCanStart({
      phase: GamePhase.WAITING,
      minPlayers: 2,
      players: [readyPlayer('a'), readyPlayer('b', { ready: false })],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe(ErrorCode.NOT_ALL_READY);
      expect(result.message).toContain('1');
    }
  });
});

describe('pickNextHost', () => {
  it('移交给第一位在线玩家', () => {
    const nextHost = pickNextHost(
      [readyPlayer('a'), readyPlayer('b', { online: false }), readyPlayer('c')],
      'leaving',
    );
    expect(nextHost?.id).toBe('a');
  });

  it('全离线时退回第一位玩家', () => {
    const nextHost = pickNextHost(
      [readyPlayer('a', { online: false }), readyPlayer('b', { online: false })],
      'leaving',
    );
    expect(nextHost?.id).toBe('a');
  });

  it('没有剩余玩家时返回 null', () => {
    expect(pickNextHost([readyPlayer('only')], 'only')).toBeNull();
  });
});

describe('findOfflineDuplicates', () => {
  const nicknames: Record<string, string> = {
    stale: '小明',
    alive: '小明',
    other: '小红',
  };
  const nicknameOf = (playerId: string): string => nicknames[playerId] ?? '';

  it('只返回同名且离线的玩家', () => {
    const duplicates = findOfflineDuplicates(
      [readyPlayer('stale', { online: false }), readyPlayer('alive'), readyPlayer('other')],
      nicknameOf,
      '小明',
    );
    expect(duplicates).toEqual(['stale']);
  });

  it('不会误伤在线的同名玩家', () => {
    const duplicates = findOfflineDuplicates(
      [readyPlayer('alive'), readyPlayer('alive2')],
      () => '小明',
      '小明',
    );
    expect(duplicates).toEqual([]);
  });

  it('昵称不同时不返回任何结果', () => {
    const duplicates = findOfflineDuplicates(
      [readyPlayer('stale', { online: false })],
      nicknameOf,
      '小刚',
    );
    expect(duplicates).toEqual([]);
  });
});
