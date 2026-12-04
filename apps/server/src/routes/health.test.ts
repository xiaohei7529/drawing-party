import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../app';

describe('GET /api/health', () => {
  it('数据库正常时返回 ok', async () => {
    const app = createApp({ checkDatabase: async () => true, version: '0.1.0' });
    const response = await request(app).get('/api/health');
    expect(response.status).toBe(200);
    expect(response.body.status).toBe('ok');
    expect(response.body.db).toBe('ok');
    expect(response.body.version).toBe('0.1.0');
    expect(typeof response.body.serverTime).toBe('number');
  });

  it('数据库异常时返回 degraded', async () => {
    const app = createApp({ checkDatabase: async () => false, version: '0.1.0' });
    const response = await request(app).get('/api/health');
    expect(response.status).toBe(200);
    expect(response.body.status).toBe('degraded');
    expect(response.body.db).toBe('down');
  });

  it('未知路由返回 404', async () => {
    const app = createApp({ checkDatabase: async () => true });
    const response = await request(app).get('/api/unknown');
    expect(response.status).toBe(404);
  });
});
