/**
 * 房间密码哈希：使用 scrypt + 随机盐，避免明文存储。
 * 格式：scrypt$<saltHex>$<hashHex>
 */
import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback);

const KEY_LENGTH = 32;

/** 对密码做哈希，返回可存储的字符串。 */
export async function hashPassword(plainPassword: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = (await scrypt(plainPassword, salt, KEY_LENGTH)) as Buffer;
  return `scrypt$${salt.toString('hex')}$${derived.toString('hex')}`;
}

/** 校验密码是否与哈希匹配（恒定时间比较）。 */
export async function verifyPassword(plainPassword: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }
  const saltHex = parts[1];
  const hashHex = parts[2];
  if (!saltHex || !hashHex) {
    return false;
  }

  const salt = Buffer.from(saltHex, 'hex');
  const expected = Buffer.from(hashHex, 'hex');
  const derived = (await scrypt(plainPassword, salt, expected.length || KEY_LENGTH)) as Buffer;

  if (derived.length !== expected.length) {
    return false;
  }
  return timingSafeEqual(derived, expected);
}
