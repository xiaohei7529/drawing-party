/**
 * PrismaClient 单例，避免开发热重载时重复实例化。
 */
import { PrismaClient } from '@prisma/client';
import { logger } from '../logger';

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: ['warn', 'error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

logger.debug('PrismaClient 已初始化');
