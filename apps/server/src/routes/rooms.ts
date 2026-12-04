/**
 * 房间相关 HTTP 路由（大厅列表）。
 */
import { Router } from 'express';
import type { RoomListResult } from '@drawing-party/protocol';
import { logger } from '../logger';

export interface RoomRouterDeps {
  listRooms: () => Promise<RoomListResult>;
}

export function createRoomRouter(deps: RoomRouterDeps): Router {
  const router = Router();

  router.get('/rooms', async (_request, response, next) => {
    try {
      const result = await deps.listRooms();
      response.status(200).json(result);
    } catch (error) {
      logger.error({ error }, '查询房间列表失败');
      next(error);
    }
  });

  return router;
}
