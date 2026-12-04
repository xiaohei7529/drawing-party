/**
 * P0 连通性验证脚本：使用 colyseus.js 创建/加入 "game" 房间，验证状态同步与消息链路。
 * 运行（在仓库根）：pnpm --filter @drawing-party/web exec node scripts/verify-room.mjs
 */
import { Client } from 'colyseus.js';

const endpoint = process.env.COLYSEUS_URL || 'http://localhost:2567';

function withTimeout(promise, ms, label) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(`超时: ${label}`)), ms)),
  ]);
}

async function main() {
  const clientA = new Client(endpoint);
  const clientB = new Client(endpoint);

  const roomA = await withTimeout(clientA.joinOrCreate('game', { nickname: '验证者A' }), 8000, 'A 加入');
  console.log('OK A 加入房间, roomId =', roomA.roomId, 'sessionId =', roomA.sessionId);

  const roomB = await withTimeout(clientB.joinById(roomA.roomId, { nickname: '验证者B' }), 8000, 'B 加入');
  console.log('OK B 加入同一房间, sessionId =', roomB.sessionId);

  await new Promise((resolve) => setTimeout(resolve, 500));

  const playerCount = roomA.state.players.size;
  console.log('INFO 房间玩家人数 =', playerCount);
  if (playerCount !== 2) {
    throw new Error(`期望 2 名玩家，实际 ${playerCount}`);
  }

  const pong = await withTimeout(
    new Promise((resolve) => {
      roomA.onMessage('system.notice', (message) => resolve(message));
      roomA.send('ping', {});
    }),
    5000,
    'ping/pong',
  );
  console.log('OK 消息链路正常, 收到 system.notice =', JSON.stringify(pong));

  await roomA.leave();
  await roomB.leave();
  console.log('OK 全部验证通过');
  process.exit(0);
}

main().catch((error) => {
  console.error('FAIL 验证失败:', error.message);
  process.exit(1);
});
