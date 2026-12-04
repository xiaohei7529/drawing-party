/**
 * 词语遮罩：向非画师展示字数占位，绝不泄露答案。
 */

/** 生成与词长一致的占位符，如「＿＿＿」。 */
export function buildWordMask(wordLength: number): string {
  const safeLength = Math.max(0, Math.floor(wordLength));
  return '＿'.repeat(safeLength);
}
