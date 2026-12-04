import { describe, expect, it } from 'vitest';
import { corsOrigins, parseEnv } from './env';

describe('parseEnv', () => {
  it('缺省时填充默认值', () => {
    const parsed = parseEnv({ DATABASE_URL: 'mysql://root@127.0.0.1:3306/drawing_party' });
    expect(parsed.NODE_ENV).toBe('development');
    expect(parsed.PORT).toBe(2567);
    expect(parsed.LOG_LEVEL).toBe('info');
  });

  it('缺少 DATABASE_URL 时抛错', () => {
    expect(() => parseEnv({})).toThrowError(/DATABASE_URL/);
  });

  it('强制 PORT 为数字', () => {
    const parsed = parseEnv({
      DATABASE_URL: 'mysql://root@127.0.0.1:3306/drawing_party',
      PORT: '4000',
    });
    expect(parsed.PORT).toBe(4000);
  });
});

describe('corsOrigins', () => {
  it('按逗号拆分并去空白', () => {
    expect(corsOrigins('http://a.com, http://b.com ')).toEqual(['http://a.com', 'http://b.com']);
  });
});
