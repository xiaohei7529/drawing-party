/**
 * 回归验证：加入房间不应直接跳游戏页、同一昵称不应重复出现。
 *
 * 用法：node apps/web/scripts/verify-join-regression.mjs
 */
import { Client } from 'colyseus.js';

const ENDPOINT = process.env.COLYSEUS_URL ?? 'http://localhost:2567';

let failures = 0;

function ok(label, extra = '') {
  console.log(`OK   ${label}${extra ? ` | ${extra}` : ''}`);
}

function fail(label, detail) {
  failures += 1;
  console.error(`FAIL ${label} | ${detail}`);
}

function waitForState(room, predicate, label, timeoutMs = 10_000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`等待状态超时（${label}）`)), timeoutMs);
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

  const hostRoom = await hostClient.create('game', { nickname: '房主' });

  // 关键点 1：create()/joinById() 刚返回时，首个 patch 尚未到达。
  // 客户端此时拿到的是空 schema，若代码直接读 state.phase 会得到 undefined，
  // 前端把它当作"已离开 WAITING"就会误跳游戏页。
  const phaseAtReturn = hostRoom.state.phase;
  if (phaseAtReturn === undefined) {
    ok('create() 返回时状态尚未同步（前端必须据此拦住跳转）', `phase=${String(phaseAtReturn)}`);
  } else {
    ok('create() 返回时状态已同步（前端判据仍安全）', `phase=${String(phaseAtReturn)}`);
  }

  await waitForState(hostRoom, (s) => typeof s.code === 'string' && s.code.length === 6, '房间号');
  if (hostRoom.state.phase === 'WAITING') {
    ok('首次同步后阶段为 WAITING', `code=${hostRoom.state.code}`);
  } else {
    fail('首次同步后应为 WAITING', `phase=${hostRoom.state.phase}`);
  }

  // 关键点 2：客人加入后阶段仍应是 WAITING，不能自动开始。
  const guestRoom = await guestClient.joinById(hostRoom.roomId, { nickname: '客人' });
  await waitForState(hostRoom, (s) => s.players.size === 2, '两人到齐');
  if (hostRoom.state.phase === 'WAITING' && guestRoom.state.phase === 'WAITING') {
    ok('客人加入后仍停留在 WAITING（不会误跳游戏页）');
  } else {
    fail(
      '加入后应停留在 WAITING',
      `host=${hostRoom.state.phase} guest=${guestRoom.state.phase}`,
    );
  }

  // 关键点 3：模拟「刷新页面」——旧的连接异常断开且未主动 leave，
  // 服务端会把它标记为离线并保留 60 秒宽限期。此时同名玩家重新加入，
  // 应清理离线残留，而不是让房间里出现两个同名玩家。
  // 先直接关闭底层连接（等价于关标签页/刷新），让旧的 guest 变成离线残留。
  // 注意 1006 是保留码，主动 close 会抛 InvalidAccessError；用 4001 表示异常断开。
  guestRoom.connection.close(4001, 'simulate refresh');
  await waitForState(hostRoom, (s) => s.players.get(guestRoom.sessionId)?.online === false, '旧连接变离线');
  ok('刷新模拟：旧连接被标记为离线而非移除');

  const secondClient = new Client(ENDPOINT);
  const rejoinedRoom = await secondClient.joinById(hostRoom.roomId, { nickname: '客人' });
  await waitForState(hostRoom, (s) => s.players.size === 2, '同名重进后仍为 2 人');

  const nicknames = Array.from(hostRoom.state.players.values()).map((player) => player.nickname);
  const guestCount = nicknames.filter((name) => name === '客人').length;
  if (hostRoom.state.players.size === 2 && guestCount === 1) {
    ok('同名重进后房间里只有一个「客人」', `players=${nicknames.join(',')}`);
  } else {
    fail('同名重进后不应重复', `players=${nicknames.join(',')}`);
  }

  // 收尾：旧连接已手工关闭，其 leave() 既可能 reject 也可能一直不 resolve，
  // 所以统一加超时兜底，避免脚本卡在清理阶段。
  const leaveWithTimeout = (targetRoom, ms = 3000) =>
    Promise.race([
      targetRoom.leave(true).catch(() => undefined),
      new Promise((resolve) => setTimeout(resolve, ms)),
    ]);

  await leaveWithTimeout(rejoinedRoom);
  await leaveWithTimeout(guestRoom);
  await leaveWithTimeout(hostRoom);

  console.log('');
  if (failures === 0) {
    console.log('OK   加入流程回归验证通过');
  } else {
    console.error(`FAIL ${failures} 项验证失败`);
    process.exitCode = 1;
  }
  process.exit(process.exitCode ?? 0);
}

main().catch((error) => {
  console.error('FAIL 脚本异常', error);
  process.exitCode = 1;
});
