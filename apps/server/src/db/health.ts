/**
 * 数据库连通性检查。
 */
import { prisma } from './prisma';

export async function checkDatabase(): Promise<boolean> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return true;
  } catch {
    return false;
  }
}
