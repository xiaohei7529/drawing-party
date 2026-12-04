/**
 * Express 应用工厂。集中装配中间件、路由与错误处理。
 */
import express, { type ErrorRequestHandler } from 'express';
import cors from 'cors';
import { env, corsOrigins } from './config/env';
import { logger } from './logger';
import { APP_VERSION } from './version';
import { createHealthRouter, type HealthRouterDeps } from './routes/health';
import { checkDatabase } from './db/health';
import { createRoomRouter, type RoomRouterDeps } from './routes/rooms';

export interface AppOptions {
  checkDatabase?: HealthRouterDeps['checkDatabase'];
  version?: string;
  listRooms?: RoomRouterDeps['listRooms'];
}

export function createApp(options: AppOptions = {}): express.Express {
  const app = express();

  app.use(
    cors({
      origin: corsOrigins(env.CORS_ORIGIN),
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '64kb' }));

  const healthDeps: HealthRouterDeps = {
    checkDatabase: options.checkDatabase ?? checkDatabase,
    version: options.version ?? APP_VERSION,
  };
  app.use('/api', createHealthRouter(healthDeps));

  if (options.listRooms) {
    app.use('/api', createRoomRouter({ listRooms: options.listRooms }));
  }

  app.use((_request, response) => {
    response.status(404).json({ code: 404, message: 'Not Found' });
  });

  const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
    logger.error({ error }, '未处理的请求错误');
    response.status(500).json({ code: 500, message: 'Internal Server Error' });
  };
  app.use(errorHandler);

  return app;
}
