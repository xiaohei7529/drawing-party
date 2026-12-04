/**
 * 通用 ID / 工具函数。
 */
import { randomInt, randomUUID } from 'node:crypto';

/** 生成唯一标识。 */
export function generateId(): string {
  return randomUUID();
}

/** 生成指定长度的纯数字房间号（保留前导零为字符串）。 */
export function generateRoomCode(length = 6): string {
  let code = '';
  for (let index = 0; index < length; index += 1) {
    code += String(randomInt(0, 10));
  }
  return code;
}

/**
 * 生成不重复的房间号：反复生成直到不与已存在集合冲突。
 * @param existing 已存在的房间号集合
 * @param length 房间号长度
 * @param maxAttempts 最大尝试次数，超出抛错避免死循环
 */
export function generateUniqueRoomCode(
  existing: ReadonlySet<string>,
  length = 6,
  maxAttempts = 1000,
): string {
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const candidate = generateRoomCode(length);
    if (!existing.has(candidate)) {
      return candidate;
    }
  }
  throw new Error('无法生成唯一房间号，房间数量可能已达上限');
}
