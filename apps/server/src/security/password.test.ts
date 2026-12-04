import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from './password';

describe('password', () => {
  it('哈希结果不包含明文且格式正确', async () => {
    const hash = await hashPassword('secret-123');
    expect(hash).not.toContain('secret-123');
    expect(hash.startsWith('scrypt$')).toBe(true);
    expect(hash.split('$')).toHaveLength(3);
  });

  it('相同密码两次哈希结果不同（随机盐）', async () => {
    const first = await hashPassword('same-password');
    const second = await hashPassword('same-password');
    expect(first).not.toBe(second);
  });

  it('正确密码校验通过', async () => {
    const hash = await hashPassword('correct-horse');
    await expect(verifyPassword('correct-horse', hash)).resolves.toBe(true);
  });

  it('错误密码校验失败', async () => {
    const hash = await hashPassword('correct-horse');
    await expect(verifyPassword('wrong-horse', hash)).resolves.toBe(false);
  });

  it('非法哈希串安全返回 false', async () => {
    await expect(verifyPassword('anything', 'not-a-valid-hash')).resolves.toBe(false);
    await expect(verifyPassword('anything', 'scrypt$$')).resolves.toBe(false);
  });
});
