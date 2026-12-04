import { describe, expect, it } from 'vitest';
import { generateId, generateRoomCode } from './id';

describe('generateRoomCode', () => {
  it('生成指定长度的纯数字房间号', () => {
    const code = generateRoomCode(6);
    expect(code).toHaveLength(6);
    expect(/^\d{6}$/.test(code)).toBe(true);
  });
});

describe('generateId', () => {
  it('生成非空且唯一的 ID', () => {
    const first = generateId();
    const second = generateId();
    expect(first.length).toBeGreaterThan(0);
    expect(first).not.toBe(second);
  });
});
