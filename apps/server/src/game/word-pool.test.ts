import { describe, expect, it } from 'vitest';
import { buildWordMask } from './word-mask';
import { pickWordOptions, type WordEntry } from './word-pool';

const entries: WordEntry[] = [
  { word: '火山', aliases: [], category: '自然' },
  { word: '彩虹', aliases: [], category: '自然' },
  { word: '机器人', aliases: [], category: '科技' },
  { word: '潜水艇', aliases: ['潜艇'], category: '交通' },
];

describe('buildWordMask', () => {
  it('生成与词长一致的占位符', () => {
    expect(buildWordMask(3)).toBe('＿＿＿');
  });

  it('长度为 0 时返回空串', () => {
    expect(buildWordMask(0)).toBe('');
  });

  it('负值按 0 处理', () => {
    expect(buildWordMask(-5)).toBe('');
  });
});

describe('pickWordOptions', () => {
  it('抽取指定数量且不重复', () => {
    const picked = pickWordOptions(entries, 3, () => 0);
    expect(picked).toHaveLength(3);
    const uniqueWords = new Set(picked.map((entry) => entry.word));
    expect(uniqueWords.size).toBe(3);
  });

  it('请求数量超过词库大小时返回全部', () => {
    const picked = pickWordOptions(entries, 10, () => 0);
    expect(picked).toHaveLength(entries.length);
  });

  it('词库为空返回空数组', () => {
    expect(pickWordOptions([], 3)).toEqual([]);
  });

  it('数量为 0 返回空数组', () => {
    expect(pickWordOptions(entries, 0)).toEqual([]);
  });

  it('不修改原词库', () => {
    const snapshot = entries.map((entry) => entry.word);
    pickWordOptions(entries, 2, () => 0.5);
    expect(entries.map((entry) => entry.word)).toEqual(snapshot);
  });
});
