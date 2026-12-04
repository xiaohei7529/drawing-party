/**
 * P2 端到端验证：完整一局（开始→报名→选词→绘画→猜词→结算→结束）。
 * 用法：node apps/web/scripts/verify-game.mjs
 */
import { Client } from 'colyseus.js';

const ENDPOINT = process.env.COLYSEUS_URL ?? 'http://localhost:2567';

const MessageType = {
  RoomInfo: 'room.info',
  PlayerReady: 'player.ready',
  GameStart: 'game.start',
  GameStarted: 'game.started',
  GamePhaseChanged: 'game.phase_changed',
  GameVolunteer: 'game.volunteer',
  GameWordOptions: 'game.word_options',
  GameWordSelect: 'game.word_select',
  GameWordSelected: 'game.word_selected',
  GameArtistSelected: 'game.artist_selected',
  AnswerSubmit: 'answer.submit',
  AnswerCorrect: 'answer.correct',
  AnswerPlayerGuessed: 'answer.player_guessed',
  ScoreRoundResult: 'score.round_result',
  ScoreFinalResult: 'score.final_result',
};

let failures = 0;

function ok(label, extra = '') {
  console.log(`OK   ${label}${extra ? ` | ${extra}` : ''}`);
}

function fail(label, detail) {
  failures += 1;
  console.error(`FAIL ${label} | ${detail}`);
}

function waitMessage(room, type, timeoutMs = 15_000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`等待消息 ${type} 超时`)), timeoutMs);
    const off = room.onMessage(type, (payload) => {
      clearTimeout(timer);
      off();
      resolve(payload);
    });
  });
}

function waitForState(room, predicate, label, timeoutMs = 20_000) {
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

/**
 * 在多个房间上同时监听同一消息，返回首个收到的 { room, payload }。
 * 用于"还不知道谁是画师"的场景，避免消息早于监听器注册而丢失。
 */
function waitMessageOnAny(rooms, type, timeoutMs = 15_000) {
  return new Promise((resolve, reject) => {
    const offCallbacks = [];
    const timer = setTimeout(() => {
      offCallbacks.forEach((off) => off());
      reject(new Error(`等待消息 ${type} 超时（多房间）`));
    }, timeoutMs);
    rooms.forEach((room) => {
      const off = room.onMessage(type, (payload) => {
        clearTimeout(timer);
        offCallbacks.forEach((cleanup) => cleanup());
        resolve({ room, payload });
      });
      offCallbacks.push(off);
    });
  });
}

async function main() {
  const hostClient = new Client(ENDPOINT);
  const guestClient = new Client(ENDPOINT);
  const hostRoom = await hostClient.create('game', { nickname: '房主甲' });
  await waitForState(hostRoom, (s) => typeof s.code === 'string' && s.code.length === 6, '房间号');
  ok('创建房间', `code=${hostRoom.state.code}`);
  // 把总轮数改为 1 轮，缩短验证时间
  hostRoom.send('room.settings_update', { totalRounds: 1, drawingDurationMs: 10_000 });
  await waitForState(hostRoom, (s) => s.settings.totalRounds === 1, '轮数改为 1');
  ok('房主修改配置', `totalRounds=${hostRoom.state.settings.totalRounds}`);
  const guestRoom = await guestClient.joinById(hostRoom.roomId, { nickname: '玩家乙' });
  await waitForState(hostRoom, (s) => s.players.size === 2, '两人到齐');
  ok('两名玩家就绪');
  // 准备
  guestRoom.send(MessageType.PlayerReady, {});
  await waitForState(hostRoom, (s) => s.players.get(guestRoom.sessionId)?.ready === true, '准备');
  // 开始游戏
  const phaseStart = waitMessage(hostRoom, MessageType.GamePhaseChanged);
  hostRoom.send(MessageType.GameStart, {});
  const startedPayload = await phaseStart;
  if (startedPayload?.data?.phase === 'STARTING') {
    ok('游戏开始进入 STARTING', `round=${startedPayload.data.roundNumber}`);
  } else {
    fail('游戏开始', JSON.stringify(startedPayload).slice(0, 200));
  }
  // 等报名阶段
  await waitForState(hostRoom, (s) => s.phase === 'VOLUNTEER', '进入报名');
  ok('进入报名阶段');
  // 客人报名
  const volunteerList = waitMessage(hostRoom, 'game.volunteer_list');
  guestRoom.send(MessageType.GameVolunteer, {});
  await volunteerList;
  await waitForState(
    hostRoom,
    (s) => Array.from(s.volunteers).includes(guestRoom.sessionId),
    '报名成功',
  );
  ok('客人报名成为画师候选');
  // 候选词只发给画师，但此刻还不知道谁是画师，先在两个房间上都挂监听
  const wordOptionsPending = waitMessageOnAny([hostRoom, guestRoom], MessageType.GameWordOptions, 20_000);
  await waitForState(hostRoom, (s) => s.phase === 'WORD_SELECTION', '进入选词', 20_000);
  const artistId = hostRoom.state.artistId;
  const artistRoom = artistId === hostRoom.sessionId ? hostRoom : guestRoom;
  const otherRoom = artistId === hostRoom.sessionId ? guestRoom : hostRoom;
  ok('画师已选出', JSON.stringify({ artistId }));

  if (artistId !== guestRoom.sessionId) {
    // 只有客人报名，理应选中客人
    fail('画师应为报名者', `期望 ${guestRoom.sessionId} 实际 ${artistId}`);
  }
  // 画师收到候选词；同时确认收到方确实是画师
  const { room: optionsReceiverRoom, payload: optionsPayload } = await wordOptionsPending;
  if (optionsReceiverRoom.sessionId !== artistId) {
    fail('候选词接收方', `收到方 ${optionsReceiverRoom.sessionId} 不是画师 ${artistId}`);
  } else {
    ok('候选词只发给了画师');
  }
  const options = optionsPayload?.data?.options ?? [];
  if (options.length === 3) {
    ok('画师收到 3 个候选词', options.join(' / '));
  } else {
    fail('候选词数量', JSON.stringify(options));
  }
  // 画师选词
  const chosenWord = options[0];
  const wordSelected = waitMessageOnAny([hostRoom, guestRoom], MessageType.GameWordSelected, 10_000);
  artistRoom.send(MessageType.GameWordSelect, { word: chosenWord });
  const { payload: wordSelectedPayload } = await wordSelected;
  await waitForState(hostRoom, (s) => s.phase === 'DRAWING', '进入绘画');
  ok('进入绘画阶段', `mask=${wordSelectedPayload?.data?.wordMask}`);
  if (JSON.stringify(wordSelectedPayload).includes(chosenWord)) {
    fail('词语泄露', 'word_selected 广播包含答案');
  } else {
    ok('广播不含答案，仅字数占位');
  }
  // 画师猜自己被拒绝
  const artistRejected = waitMessage(artistRoom, 'answer.wrong', 3000).catch(() => null);
  artistRoom.send(MessageType.AnswerSubmit, { answer: chosenWord });
  const rejectedPayload = await artistRejected;
  if (rejectedPayload?.code === 3004) {
    ok('画师猜自己的词被拒绝', `code=${rejectedPayload.code}`);
  } else {
    fail('画师猜词应被拒绝', JSON.stringify(rejectedPayload).slice(0, 150));
  }
  // 错误答案
  otherRoom.send(MessageType.AnswerSubmit, { answer: '完全不相关的答案' });
  await new Promise((resolve) => setTimeout(resolve, 300));
  if (hostRoom.state.guessedCount === 0) {
    ok('错误答案不计分');
  } else {
    fail('错误答案不计分', `guessedCount=${hostRoom.state.guessedCount}`);
  }
  // 正确答案
  const correctPayload = await (async () => {
    const pending = waitMessage(otherRoom, MessageType.AnswerCorrect);
    otherRoom.send(MessageType.AnswerSubmit, { answer: chosenWord });
    return pending;
  })();
  if (correctPayload?.data?.rank === 1 && correctPayload?.data?.gained === 100) {
    ok('猜中得 100 分并收到回执', `rank=1 total=${correctPayload.data.totalScore}`);
  } else {
    fail('猜中回执', JSON.stringify(correctPayload).slice(0, 200));
  }
  // 全部猜中 → 提前结算
  const roundResult = await waitMessage(hostRoom, MessageType.ScoreRoundResult);
  await waitForState(hostRoom, (s) => s.phase === 'ROUND_RESULT', '进入结算');
  if (roundResult?.data?.reason === 'ALL_GUESSED') {
    ok('全部猜中后提前结算', `answer=${roundResult.data.word}`);
  } else {
    fail('提前结算', JSON.stringify(roundResult).slice(0, 200));
  }
  if (roundResult?.data?.artistScore === 20) {
    ok('画师因 1 人猜中获得 20 分', `artistScore=${roundResult.data.artistScore}`);
  } else {
    fail('画师加分', `artistScore=${roundResult?.data?.artistScore}`);
  }
  // 等整局结束
  const finalResult = await waitMessage(hostRoom, MessageType.ScoreFinalResult, 30_000);
  await waitForState(hostRoom, (s) => s.phase === 'GAME_FINISHED', '游戏结束', 30_000);
  const ranking = finalResult?.data?.ranking ?? [];
  if (ranking.length === 2 && ranking[0]?.score >= ranking[1]?.score) {
    ok('最终排名按分数降序', ranking.map((e) => `${e.nickname}:${e.score}`).join(' > '));
  } else {
    fail('最终排名', JSON.stringify(ranking));
  }
  await guestRoom.leave(true);
  await hostRoom.leave(true);
  console.log('');
  if (failures === 0) {
    console.log('OK   全部 P2 验证通过');
  } else {
    console.error(`FAIL ${failures} 项验证失败`);
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error('FAIL 脚本异常', error);
  process.exitCode = 1;
});
