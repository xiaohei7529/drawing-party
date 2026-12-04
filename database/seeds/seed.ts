/**
 * 数据库种子脚本：写入示例词条与一个示例房间，便于 P0 验证 DB 读写闭环。
 * 运行：pnpm --filter @drawing-party/server db:seed
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const sampleWords = [
  { word: '火山', aliases: '火山口', difficulty: 'EASY', category: '自然' },
  { word: '潜水艇', aliases: '潜艇,潜水艇', difficulty: 'NORMAL', category: '交通' },
  { word: '机器人', aliases: '机械人', difficulty: 'NORMAL', category: '科技' },
  { word: '彩虹', aliases: '', difficulty: 'EASY', category: '自然' },
  { word: '打字机', aliases: 'typewriter', difficulty: 'HARD', category: '物品' },
];

async function main(): Promise<void> {
  for (const word of sampleWords) {
    await prisma.word.upsert({
      where: { id: `seed-${word.word}` },
      update: { ...word, enabled: true },
      create: { id: `seed-${word.word}`, ...word, enabled: true },
    });
  }

  await prisma.room.upsert({
    where: { code: 'DEMO01' },
    update: { status: 'WAITING' },
    create: { code: 'DEMO01', status: 'WAITING' },
  });

  const wordCount = await prisma.word.count();
  const roomCount = await prisma.room.count();
  console.log(`种子数据完成：words=${wordCount}, rooms=${roomCount}`);
}

main()
  .catch((error) => {
    console.error('种子数据失败:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
