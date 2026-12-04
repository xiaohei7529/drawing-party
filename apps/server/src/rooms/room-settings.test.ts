import { describe, expect, it } from 'vitest';
import { DEFAULT_ROOM_SETTINGS, ErrorCode } from '@drawing-party/constants';
import { AppError } from '../errors/AppError';
import { createDefaultRoomSettings, mergeRoomSettings } from './room-settings';

describe('mergeRoomSettings', () => {
  it('空 patch 返回与基础配置等值的副本', () => {
    const base = createDefaultRoomSettings();
    const merged = mergeRoomSettings(base, {});
    expect(merged).toEqual(base);
    expect(merged).not.toBe(base);
  });

  it('合并合法字段', () => {
    const merged = mergeRoomSettings(createDefaultRoomSettings(), {
      totalRounds: 15,
      drawingDurationMs: 120_000,
    });
    expect(merged.totalRounds).toBe(15);
    expect(merged.drawingDurationMs).toBe(120_000);
    expect(merged.volunteerDurationMs).toBe(DEFAULT_ROOM_SETTINGS.volunteerDurationMs);
  });

  it.each([
    ['小于下限', { totalRounds: 0 }],
    ['大于上限', { totalRounds: 999 }],
    ['非整数', { drawingDurationMs: 10_000.5 }],
  ])('非法配置抛 AppError：%s', (_label, patch) => {
    expect(() => mergeRoomSettings(createDefaultRoomSettings(), patch)).toThrowError(AppError);
    try {
      mergeRoomSettings(createDefaultRoomSettings(), patch);
    } catch (error) {
      expect((error as AppError).code).toBe(ErrorCode.INVALID_PAYLOAD);
    }
  });
});

describe('createDefaultRoomSettings', () => {
  it('返回可安全修改的副本', () => {
    const first = createDefaultRoomSettings();
    first.totalRounds = 99;
    expect(createDefaultRoomSettings().totalRounds).toBe(DEFAULT_ROOM_SETTINGS.totalRounds);
  });
});
