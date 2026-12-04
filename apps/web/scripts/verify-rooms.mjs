/**
 * P1 端到端验证：创建/加入/准备/开始/房主转移/密码校验/大厅列表。
 * 用法：node apps/web/scripts/verify-rooms.mjs
 */
import { Client } from 'colyseus.js';

const ENDPOINT = process.env.COLYSEUS_URL ?? 'http://localhost:2567';
const HTTP_ENDPOINT = process.env.API_URL ?? 'http://localhost:2567';

const MessageType = {
  RoomInfo: 'room.info',
  PlayerReady: 'player.ready',
  PlayerStatus: 'player.status',
  RoomPlayerLeft: 'room.player_left',
  RoomHostChanged: 'room.host_changed',
  GameStart: 'game.start',
  GameStarted: 'game.started',
};

let failures = 0;

function ok(label, extra = '') {
  console.log(`OK   ${label}${extra ? ` | ${extra}` : ''}`);
}

function fail(label, detail) {
  failures += 1;
  console.error(`FAIL ${label} | ${detail}`);
}

function waitMessage(room, type, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`等待消息 ${type} 超时`)), timeoutMs);
    const off = room.onMessage(type, (payload) => {
      clearTimeout(timer);
      off();
      resolve(payload);
    });
  });
}

/** 等待房间状态满足条件（初始状态是异步到达的）。 */
function waitForState(room, predicate, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('等待房间状态超时')), timeoutMs);
    const check = () => {
      if (predicate(room.state)) {
        clearTimeout(timer);
        room.onStateChange.remove(check);
        resolve(room.state);
      }
    };
    room.onStateChange(check);
    check();
  });
}

async function main() {
  const hostClient = new Client(ENDPOINT);
  const guestClient = new Client(ENDPOINT);

  // 1. 房主创建房间
  const hostRoom = await hostClient.create('game', { nickname: '房主甲' });
  await waitForState(hostRoom, (state) => typeof state.code === 'string' && state.code.length === 6);
  const code = hostRoom.state.code;
  if (typeof code === 'string' && code.length === 6) {
    ok('创建房间', `code=${code}`);
  } else {
    fail('创建房间', `房间号非法: ${code}`);
  }

  if (hostRoom.state.players.get(hostRoom.sessionId)?.isHost === true) {
    ok('首名玩家自动成为房主');
  } else {
    fail('首名玩家自动成为房主', 'isHost 不为 true');
  }

  // 2. 第二人加入
  const joinNotice = waitMessage(hostRoom, MessageType.RoomInfo);
  const guestRoom = await guestClient.joinById(hostRoom.roomId, { nickname: '玩家乙' });
  await joinNotice;
  await waitForState(hostRoom, (state) => state.players.size === 2);
  await waitForState(guestRoom, (state) => state.players.size === 2);

  if (hostRoom.state.players.size === 2 && guestRoom.state.players.size === 2) {
    ok('第二名玩家加入并同步状态', `players=${hostRoom.state.players.size}`);
  } else {
    fail('第二名玩家加入', `host=${hostRoom.state.players.size} guest=${guestRoom.state.players.size}`);
  }

  // 3. 未全部准备时开始应被拒绝
  // 错误响应只回给发起请求的房主本人（不广播）
  const notAllReady = waitMessage(hostRoom, MessageType.GameStarted).catch(() => null);
  hostRoom.send(MessageType.GameStart, {});
  const rejected = await notAllReady;
  if (rejected === null) {
    fail('未全部准备应拒绝开始', '未收到拒绝响应');
  } else if (rejected.code === 3006) {
    ok('未全部准备时拒绝开始', `code=${rejected.code}`);
  } else {
    fail('未全部准备应返回 NOT_ALL_READY', `code=${rejected.code}`);
  }

  // 4. 客人准备
  const readyBroadcast = waitMessage(guestRoom, MessageType.PlayerStatus);
  guestRoom.send(MessageType.PlayerReady, {});
  await readyBroadcast;
  await waitForState(hostRoom, (state) => state.players.get(guestRoom.sessionId)?.ready === true);

  const guestState = hostRoom.state.players.get(guestRoom.sessionId);
  if (guestState?.ready === true) {
    ok('准备状态已同步');
  } else {
    fail('准备状态已同步', `ready=${guestState?.ready}`);
  }

  // 5. 房主开始游戏
  const started = waitMessage(guestRoom, MessageType.GameStarted);
  hostRoom.send(MessageType.GameStart, {});
  const startedPayload = await started;
  await waitForState(hostRoom, (state) => state.phase === 'STARTING');
  if (startedPayload.code === 0 && hostRoom.state.phase === 'STARTING') {
    ok('房主开始游戏，阶段推进', `phase=${hostRoom.state.phase}`);
  } else {
    fail('房主开始游戏', `code=${startedPayload.code} phase=${hostRoom.state.phase}`);
  }

  // 6. 房主离开 -> 房主转移
  const hostChanged = waitMessage(guestRoom, MessageType.RoomHostChanged);
  await hostRoom.leave(true);
  const hostPayload = await hostChanged;
  await waitForState(guestRoom, (state) => state.hostId === guestRoom.sessionId);
  if (hostPayload.code === 0 && hostPayload.data?.hostId === guestRoom.sessionId) {
    ok('房主离开后转移房主', `newHost=${hostPayload.data.hostNickname}`);
  } else {
    fail('房主转移', JSON.stringify(hostPayload));
  }

  await guestRoom.leave(true);

  // 7. 密码房间
  const lockedRoom = await hostClient.create('game', { nickname: '密码房主', password: 'p@ss1234' });
  await waitForState(lockedRoom, (state) => state.hasPassword === true);
  if (lockedRoom.state.hasPassword === true) {
    ok('创建带密码房间', 'hasPassword=true');
  } else {
    fail('创建带密码房间', 'hasPassword 不为 true');
  }

  let missingPasswordRejected = false;
  try {
    await guestClient.joinById(lockedRoom.roomId, { nickname: '无密码' });
  } catch (error) {
    missingPasswordRejected = true;
    ok('缺密码加入被拒绝', String(error?.message ?? error).slice(0, 60));
  }
  if (!missingPasswordRejected) {
    fail('缺密码加入应被拒绝', '加入成功');
  }

  let wrongPasswordRejected = false;
  try {
    await guestClient.joinById(lockedRoom.roomId, { nickname: '错密码', password: 'wrong-pass' });
  } catch (error) {
    wrongPasswordRejected = true;
    ok('错误密码加入被拒绝', String(error?.message ?? error).slice(0, 60));
  }
  if (!wrongPasswordRejected) {
    fail('错误密码加入应被拒绝', '加入成功');
  }

  const unlockedRoom = await guestClient.joinById(lockedRoom.roomId, {
    nickname: '正确密码',
    password: 'p@ss1234',
  });
  await waitForState(unlockedRoom, (state) => state.players.size === 2);
  if (unlockedRoom.state.players.size === 2) {
    ok('正确密码加入成功', `players=${unlockedRoom.state.players.size}`);
  } else {
    fail('正确密码加入', `players=${unlockedRoom.state.players.size}`);
  }

  // 8. 大厅列表
  const listResponse = await fetch(`${HTTP_ENDPOINT}/api/rooms`);
  const listBody = await listResponse.json();
  const found = listBody.rooms?.some((room) => room.code === lockedRoom.state.code);
  if (listResponse.status === 200 && found) {
    ok('大厅列表包含当前房间', `rooms=${listBody.rooms.length} players=${listBody.totalPlayers}`);
  } else {
    fail('大厅列表', JSON.stringify(listBody).slice(0, 200));
  }

  await unlockedRoom.leave(true);
  await lockedRoom.leave(true);

  console.log('');
  if (failures === 0) {
    console.log('OK   全部 P1 验证通过');
  } else {
    console.error(`FAIL ${failures} 项验证失败`);
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error('FAIL 脚本异常', error);
  process.exitCode = 1;
});
