/**
 * 环境变量集中校验。缺失关键变量时启动即失败，禁止硬编码敏感配置。
 */
import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(2567),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL 不能为空'),
  SHADOW_DATABASE_URL: z.string().optional(),
});

export type Env = z.infer<typeof envSchema>;

/**
 * 解析并校验环境变量。
 * @param source 环境变量来源，默认 process.env，便于测试注入。
 */
export function parseEnv(source: Record<string, string | undefined> = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`环境变量校验失败: ${details}`);
  }
  return result.data;
}

/** 允许跨域来源列表 */
export const corsOrigins = (rawOrigin: string): string[] =>
  rawOrigin
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

export const env: Env = parseEnv();
