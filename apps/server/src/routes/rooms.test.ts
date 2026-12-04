import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../app';

const fakeHealth = async (): Promise<boolean> => true;

describe('GET /api/rooms', () => {
  it('返回房间列表与在线总人数', async () => {
    const app = createApp({
      checkDatabase: fakeHealth,
      listRooms: async () => ({
        rooms: [
          {
            roomId: 'room-1',
            code: '123456',
            playerCount: 3,
            maxPlayers: 20,
            phase: 'WAITING',
            hasPassword: false,
          },
        ],
        totalPlayers: 3,
      }),
    });

    const response = await request(app).get('/api/rooms');
    expect(response.status).toBe(200);
    expect(response.body.totalPlayers).toBe(3);
    expect(response.body.rooms).toHaveLength(1);
    expect(response.body.rooms[0]).toMatchObject({ code: '123456', playerCount: 3 });
  });

  it('查询失败时返回 500 而不是进程崩溃', async () => {
    const app = createApp({
      checkDatabase: fakeHealth,
      listRooms: async () => {
        throw new Error('matchMaker unavailable');
      },
    });

    const response = await request(app).get('/api/rooms');
    expect(response.status).toBe(500);
    expect(response.body).toMatchObject({ code: 500 });
  });

  it('未注入 listRooms 时该路由不存在', async () => {
    const app = createApp({ checkDatabase: fakeHealth });
    const response = await request(app).get('/api/rooms');
    expect(response.status).toBe(404);
  });
});
