/**
 * 词库访问。P2 从数据库读取；数据库不可用时回退到内置词表，保证对局不中断。
 */
import { prisma } from '../db/prisma';
import { logger } from '../logger';

export interface WordEntry {
  word: string;
  aliases: string[];
  category: string | null;
}

/** 内置兜底词库（数据库不可用或词库为空时使用）。 */
export const FALLBACK_WORDS: readonly WordEntry[] = Object.freeze([
  { word: '火山', aliases: [], category: '自然' },
  { word: '潜水艇', aliases: ['潜艇'], category: '交通' },
  { word: '机器人', aliases: [], category: '科技' },
  { word: '彩虹', aliases: [], category: '自然' },
  { word: '打字机', aliases: [], category: '物品' },
  { word: '长颈鹿', aliases: [], category: '动物' },
  { word: '摩天轮', aliases: [], category: '建筑' },
  { word: '消防车', aliases: [], category: '交通' },
  { word: '冰淇淋', aliases: ['冰激凌'], category: '食物' },
  { word: '向日葵', aliases: [], category: '植物' },
]);

function parseAliases(raw: string | null): string[] {
  if (!raw) {
    return [];
  }
  return raw
    .split(/[,，\s]+/)
    .map((alias) => alias.trim())
    .filter(Boolean);
}

/**
 * 读取可用词库。DB 异常时降级为内置词库并记录日志。
 */
export async function loadWordPool(): Promise<WordEntry[]> {
  try {
    const records = await prisma.word.findMany({
      where: { enabled: true },
      select: { word: true, aliases: true, category: true },
    });
    if (records.length === 0) {
      logger.warn('词库为空，使用内置兜底词库');
      return [...FALLBACK_WORDS];
    }
    return records.map((record) => ({
      word: record.word,
      aliases: parseAliases(record.aliases),
      category: record.category,
    }));
  } catch (error) {
    logger.warn({ error }, '读取词库失败，使用内置兜底词库');
    return [...FALLBACK_WORDS];
  }
}

/**
 * 从词库中随机抽取不重复的候选词。
 * @param pool 词库
 * @param count 需要数量
 * @param random 随机源，便于测试
 */
export function pickWordOptions(
  pool: readonly WordEntry[],
  count: number,
  random: () => number = Math.random,
): WordEntry[] {
  if (pool.length === 0 || count <= 0) {
    return [];
  }

  const remaining = [...pool];
  const picked: WordEntry[] = [];
  const targetCount = Math.min(count, remaining.length);

  for (let index = 0; index < targetCount; index += 1) {
    const pickIndex = Math.min(Math.floor(random() * remaining.length), remaining.length - 1);
    const [entry] = remaining.splice(pickIndex, 1);
    if (entry) {
      picked.push(entry);
    }
  }

  return picked;
}
