import { describe, expect, it } from 'vitest';
import { selectArtist, type ArtistCandidate } from './artist-selection';

const candidate = (id: string, overrides: Partial<ArtistCandidate> = {}): ArtistCandidate => ({
  id,
  online: true,
  hasDrawn: false,
  ...overrides,
});

describe('selectArtist', () => {
  it('优先选择已报名且未担任过的在线玩家', () => {
    const picked = selectArtist({
      candidates: [candidate('a'), candidate('b'), candidate('c')],
      volunteerIds: ['c'],
      random: () => 0,
    });
    expect(picked).toBe('c');
  });

  it('无人报名时从在线未担任者中随机选', () => {
    const picked = selectArtist({
      candidates: [candidate('a'), candidate('b')],
      volunteerIds: [],
      random: () => 0.99,
    });
    expect(picked).toBe('b');
  });

  it('已报名者均已担任过时，退回未担任者', () => {
    const picked = selectArtist({
      candidates: [candidate('a', { hasDrawn: true }), candidate('b')],
      volunteerIds: ['a'],
      random: () => 0,
    });
    expect(picked).toBe('b');
  });

  it('所有人都担任过时回到已报名者', () => {
    const picked = selectArtist({
      candidates: [candidate('a', { hasDrawn: true }), candidate('b', { hasDrawn: true })],
      volunteerIds: ['b'],
      random: () => 0,
    });
    expect(picked).toBe('b');
  });

  it('忽略离线玩家', () => {
    const picked = selectArtist({
      candidates: [candidate('a', { online: false }), candidate('b')],
      volunteerIds: ['a'],
      random: () => 0,
    });
    expect(picked).toBe('b');
  });

  it('全部离线返回 null', () => {
    const picked = selectArtist({
      candidates: [candidate('a', { online: false })],
      volunteerIds: ['a'],
    });
    expect(picked).toBeNull();
  });

  it('候选人列表为空返回 null', () => {
    expect(selectArtist({ candidates: [], volunteerIds: [] })).toBeNull();
  });

  it('random 返回 1 时不会越界', () => {
    const picked = selectArtist({
      candidates: [candidate('a'), candidate('b')],
      volunteerIds: [],
      random: () => 1,
    });
    expect(picked).toBe('b');
  });
});
