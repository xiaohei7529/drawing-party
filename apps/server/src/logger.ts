/**
 * 结构化日志（pino）。开发环境使用 pino-pretty 美化输出。
 */
import pino from 'pino';
import { env } from './config/env';

const usePretty = env.NODE_ENV === 'development';

export const logger = pino({
  level: env.LOG_LEVEL,
  ...(usePretty
    ? {
        transport: {
          target: 'pino-pretty',
          options: { colorize: true, translateTime: 'SYS:standard' },
        },
      }
    : {}),
});
