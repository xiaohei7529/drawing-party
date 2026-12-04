/**
 * 健康检查路由。DB 检查以依赖注入方式提供，便于测试。
 */
import { Router } from 'express';
import { PROTOCOL_VERSION, type HealthResponse } from '@drawing-party/protocol';

export interface HealthRouterDeps {
  checkDatabase: () => Promise<boolean>;
  version: string;
}

export function createHealthRouter(deps: HealthRouterDeps): Router {
  const router = Router();

  router.get('/health', async (_request, response, next) => {
    try {
      const dbHealthy = await deps.checkDatabase();
      const body: HealthResponse = {
        status: dbHealthy ? 'ok' : 'degraded',
        serverTime: Date.now(),
        uptimeSeconds: Math.round(process.uptime()),
        version: deps.version,
        db: dbHealthy ? 'ok' : 'down',
        protocolVersion: PROTOCOL_VERSION,
      };
      response.status(200).json(body);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
