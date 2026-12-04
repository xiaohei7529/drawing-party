import { describe, expect, it } from 'vitest';
import { isAnswerCorrect, normalizeAnswer } from './normalize-answer';

describe('normalizeAnswer', () => {
  it('去除首尾空白', () => {
    expect(normalizeAnswer('  火山  ')).toBe('火山');
  });

  it('统一全角与半角字符（NFKC）', () => {
    expect(normalizeAnswer('ＡＢＣ')).toBe('abc');
    expect(normalizeAnswer('１２３')).toBe('123');
  });

  it('英文统一为小写', () => {
    expect(normalizeAnswer('Robot')).toBe('robot');
  });

  it('去除允许忽略的标点与空格', () => {
    expect(normalizeAnswer('火 山！')).toBe('火山');
    expect(normalizeAnswer('hello, world.')).toBe('helloworld');
  });

  it('空字符串保持为空', () => {
    expect(normalizeAnswer('   ')).toBe('');
  });
});

describe('isAnswerCorrect', () => {
  it('完全匹配正确答案', () => {
    expect(isAnswerCorrect('火山', '火山')).toBe(true);
  });

  it('归一化后匹配（大小写/全角/空格）', () => {
    expect(isAnswerCorrect('  Robot ', 'robot')).toBe(true);
  });

  it('匹配别名', () => {
    expect(isAnswerCorrect('潜艇', '潜水艇', ['潜艇', 'submarine'])).toBe(true);
  });

  it('不匹配时为 false', () => {
    expect(isAnswerCorrect('海洋', '火山')).toBe(false);
  });

  it('空答案返回 false', () => {
    expect(isAnswerCorrect('   ', '火山')).toBe(false);
  });
});
