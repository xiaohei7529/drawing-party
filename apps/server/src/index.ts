/**
 * 服务入口：装配 Express + Colyseus 于同一 HTTP server，并启动监听。
 */
import { createServer } from 'node:http';
import colyseus from 'colyseus';
import { createApp } from './app';
import { env } from './config/env';
import { logger } from './logger';
import { GameRoom } from './rooms/GameRoom';
import { listRooms } from './rooms/RoomDirectory';

// colyseus 0.15 以 CJS 发布，改用默认导入后解构 Server。
const { Server } = colyseus;

async function bootstrap(): Promise<void> {
  const app = createApp({ listRooms });
  const httpServer = createServer(app);

  const gameServer = new Server({ server: httpServer });
  gameServer.define('game', GameRoom);

  await gameServer.listen(env.PORT);
  logger.info(
    { port: env.PORT, env: env.NODE_ENV },
    `画个痛快服务已启动: http://localhost:${env.PORT}`,
  );
}

bootstrap().catch((error) => {
  logger.error({ error }, '服务启动失败');
  process.exit(1);
});
