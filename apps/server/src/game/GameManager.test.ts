import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorCode, GamePhase, type RoomSettings, DEFAULT_ROOM_SETTINGS } from '@drawing-party/constants';
import { MessageType } from '@drawing-party/protocol';
import { GameState } from '../rooms/schema/GameState';
import { PlayerState } from '../rooms/schema/PlayerState';
import { AppError } from '../errors/AppError';
import { GameManager, type GameClock } from './GameManager';

// 固定词库与随机源，保证测试确定性
vi.mock('./word-pool', async () => {
  const actual = await vi.importActual<typeof import('./word-pool')>('./word-pool');
  return {
    ...actual,
    loadWordPool: vi.fn(async () => [
      { word: '火山', aliases: [], category: '自然' },
      { word: '彩虹', aliases: [], category: '自然' },
      { word: '机器人', aliases: [], category: '科技' },
    ]),
  };
});

/** 可手动推进的假时钟。 */
class FakeClock implements GameClock {
  private currentTime = 1_000_000;
  private pending: { at: number; callback: () => void; cancelled: boolean }[] = [];

  now(): number {
    return this.currentTime;
  }

  schedule(delayMs: number, callback: () => void): () => void {
    const entry = { at: this.currentTime + delayMs, callback, cancelled: false };
    this.pending.push(entry);
    return () => {
      entry.cancelled = true;
    };
  }

  /** 推进时间并执行到期回调（可重入，处理回调里再调度的情况）。 */
  advance(deltaMs: number): void {
    this.currentTime += deltaMs;
    let progressed = true;
    while (progressed) {
      progressed = false;
      const due = this.pending.filter((entry) => !entry.cancelled && entry.at <= this.currentTime);
      for (const entry of due) {
        entry.cancelled = true;
        entry.callback();
        progressed = true;
      }
      this.pending = this.pending.filter((entry) => !entry.cancelled);
    }
  }

  pendingCount(): number {
    return this.pending.filter((entry) => !entry.cancelled).length;
  }
}

interface TestHarness {
  state: GameState;
  manager: GameManager;
  clock: FakeClock;
  broadcasts: { type: string; payload: unknown }[];
  sends: { playerId: string; type: string; payload: unknown }[];
  addPlayer(id: string, nickname: string): PlayerState;
  settings: RoomSettings;
}

function createHarness(overrides: Partial<RoomSettings> = {}): TestHarness {
  const state = new GameState();
  const settings: RoomSettings = { ...DEFAULT_ROOM_SETTINGS, ...overrides };
  state.totalRounds = settings.totalRounds;
  state.settings.minPlayers = settings.minPlayers;
  state.settings.maxPlayers = settings.maxPlayers;
  state.settings.volunteerDurationMs = settings.volunteerDurationMs;
  state.settings.wordSelectionDurationMs = settings.wordSelectionDurationMs;
  state.settings.drawingDurationMs = settings.drawingDurationMs;
  state.settings.roundResultDurationMs = settings.roundResultDurationMs;

  const clock = new FakeClock();
  const broadcasts: { type: string; payload: unknown }[] = [];
  const sends: { playerId: string; type: string; payload: unknown }[] = [];

  const manager = new GameManager({
    getState: () => state,
    getSettings: () => settings,
    broadcast: (type, payload) => {
      broadcasts.push({ type, payload });
    },
    sendTo: (playerId, type, payload) => {
      sends.push({ playerId, type, payload });
    },
    clock,
  });

  function addPlayer(id: string, nickname: string): PlayerState {
    const player = new PlayerState();
    player.id = id;
    player.nickname = nickname;
    player.online = true;
    state.players.set(id, player);
    return player;
  }

  return { state, manager, clock, broadcasts, sends, addPlayer, settings };
}

/** 推进到选词阶段（画师已选出）。 */
async function driveToWordSelection(harness: TestHarness, artistId: string): Promise<void> {
  harness.manager.startGame();
  harness.clock.advance(2_000); // STARTING → VOLUNTEER
  harness.manager.registerVolunteer(artistId);
  harness.clock.advance(harness.settings.volunteerDurationMs); // VOLUNTEER → WORD_SELECTION
  await vi.waitFor(() => expect(harness.state.phase).toBe(GamePhase.WORD_SELECTION));
  await vi.waitFor(() => expect(harness.sends.length).toBeGreaterThan(0));
}

/** 推进到绘画阶段。 */
async function driveToDrawing(harness: TestHarness, artistId = 'p3', word = '火山'): Promise<void> {
  await driveToWordSelection(harness, artistId);
  harness.manager.selectWord(artistId, word);
  expect(harness.state.phase).toBe(GamePhase.DRAWING);
}

describe('GameManager', () => {
  let harness: TestHarness;

  beforeEach(() => {
    harness = createHarness({
      totalRounds: 2,
      volunteerDurationMs: 1_000,
      wordSelectionDurationMs: 1_000,
      drawingDurationMs: 2_000,
      roundResultDurationMs: 1_000,
    });
    harness.addPlayer('p1', '甲');
    harness.addPlayer('p2', '乙');
    harness.addPlayer('p3', '丙');
  });

  it('人数不足时拒绝开始', () => {
    const soloHarness = createHarness({ minPlayers: 2 });
    soloHarness.addPlayer('solo', '独狼');
    expect(() => soloHarness.manager.startGame()).toThrowError(AppError);
  });

  it('开始游戏进入 STARTING 并设置总轮数与轮次', () => {
    harness.manager.startGame();
    expect(harness.state.phase).toBe(GamePhase.STARTING);
    expect(harness.state.roundNumber).toBe(1);
    expect(harness.state.totalRounds).toBe(2);
  });

  it('重复开始游戏抛 INVALID_PHASE', () => {
    harness.manager.startGame();
    try {
      harness.manager.startGame();
      expect.unreachable('应当抛出异常');
    } catch (error) {
      expect((error as AppError).code).toBe(ErrorCode.INVALID_PHASE);
    }
  });

  it('STARTING 超时后进入 VOLUNTEER', () => {
    harness.manager.startGame();
    harness.clock.advance(2_000); // STARTING_DURATION_MS
    expect(harness.state.phase).toBe(GamePhase.VOLUNTEER);
  });

  it('报名与取消报名更新 volunteers', () => {
    harness.manager.startGame();
    harness.clock.advance(2_000);
    harness.manager.registerVolunteer('p1');
    harness.manager.registerVolunteer('p2');
    expect(Array.from(harness.state.volunteers)).toEqual(['p1', 'p2']);
    harness.manager.cancelVolunteer('p1');
    expect(Array.from(harness.state.volunteers)).toEqual(['p2']);
  });

  it('重复报名不会产生重复条目', () => {
    harness.manager.startGame();
    harness.clock.advance(2_000);
    harness.manager.registerVolunteer('p1');
    harness.manager.registerVolunteer('p1');
    expect(Array.from(harness.state.volunteers)).toEqual(['p1']);
  });

  it('非报名阶段报名抛 INVALID_PHASE', () => {
    harness.manager.startGame();
    try {
      harness.manager.registerVolunteer('p1');
      expect.unreachable('应当抛出异常');
    } catch (error) {
      expect((error as AppError).code).toBe(ErrorCode.INVALID_PHASE);
    }
  });

  it('报名超时后选出画师并进入选词，候选词只发给画师', async () => {
    harness.manager.startGame();
    harness.clock.advance(2_000); // → VOLUNTEER
    harness.manager.registerVolunteer('p3');
    harness.clock.advance(1_000); // → 触发 startWordSelection
    await vi.waitFor(() => {
      expect(harness.state.phase).toBe(GamePhase.WORD_SELECTION);
    });

    expect(harness.state.artistId).toBe('p3');
    const optionMessages = harness.sends.filter((item) => item.type === MessageType.GameWordOptions);
    expect(optionMessages).toHaveLength(1);
    expect(optionMessages[0]?.playerId).toBe('p3');

    // 非画师不会收到候选词
    const leaked = harness.sends.filter(
      (item) => item.type === MessageType.GameWordOptions && item.playerId !== 'p3',
    );
    expect(leaked).toHaveLength(0);
  });

  it('非画师选词抛 NOT_ARTIST', async () => {
    harness.manager.startGame();
    harness.clock.advance(2_000);
    harness.manager.registerVolunteer('p3');
    harness.clock.advance(1_000);
    await vi.waitFor(() => expect(harness.state.phase).toBe(GamePhase.WORD_SELECTION));

    try {
      harness.manager.selectWord('p1', '火山');
      expect.unreachable('应当抛出异常');
    } catch (error) {
      expect((error as AppError).code).toBe(ErrorCode.NOT_ARTIST);
    }
  });

  it('选词成功后进入 DRAWING 并广播词语占位符（不含答案）', async () => {
    await driveToDrawing(harness);
    expect(harness.state.wordLength).toBe(2);

    const wordSelected = harness.broadcasts.find(
      (item) => item.type === MessageType.GameWordSelected,
    );
    const payload = wordSelected?.payload as { data?: { wordMask?: string; wordLength?: number } };
    expect(payload?.data?.wordMask).toBe('＿＿');
    expect(JSON.stringify(wordSelected?.payload)).not.toContain('火山');
  });

  describe('猜词与计分', () => {
    it('按猜中顺序依次给 100 / 80 分', async () => {
      await driveToDrawing(harness);

      harness.manager.submitAnswer('p1', '火山');
      harness.manager.submitAnswer('p2', '火山');

      expect(harness.state.players.get('p1')?.score).toBe(100);
      expect(harness.state.players.get('p2')?.score).toBe(80);
      expect(harness.state.guessedCount).toBe(2);
    });

    it('错误答案不计分且不改变名次', async () => {
      await driveToDrawing(harness);
      harness.manager.submitAnswer('p1', '错误的词');
      expect(harness.state.players.get('p1')?.score).toBe(0);
      expect(harness.state.players.get('p1')?.guessedThisRound).toBe(false);
    });

    it('猜错时只给发起者回执，且回执不包含正确答案', async () => {
      await driveToDrawing(harness);
      harness.manager.submitAnswer('p1', '错误的词');

      const wrongMessages = harness.sends.filter(
        (item) => item.type === MessageType.AnswerWrong,
      );
      expect(wrongMessages).toHaveLength(1);
      expect(wrongMessages[0]?.playerId).toBe('p1');
      // 未猜中不能借回执套出答案
      expect(JSON.stringify(wrongMessages[0]?.payload)).not.toContain('火山');
    });

    it('答案支持前后空格与全半角归一化', async () => {
      await driveToDrawing(harness);
      harness.manager.submitAnswer('p1', '  火山  ');
      expect(harness.state.players.get('p1')?.guessedThisRound).toBe(true);
    });

    it('重复猜中抛 ALREADY_GUESSED', async () => {
      await driveToDrawing(harness);
      harness.manager.submitAnswer('p1', '火山');
      try {
        harness.manager.submitAnswer('p1', '火山');
        expect.unreachable('应当抛出异常');
      } catch (error) {
        expect((error as AppError).code).toBe(ErrorCode.ALREADY_GUESSED);
      }
    });

    it('画师猜自己的词被拒绝', async () => {
      await driveToDrawing(harness);
      try {
        harness.manager.submitAnswer('p3', '火山');
        expect.unreachable('应当抛出异常');
      } catch (error) {
        expect((error as AppError).code).toBe(ErrorCode.NOT_ARTIST);
      }
    });

    it('猜中的正确回执只发给猜中者本人', async () => {
      await driveToDrawing(harness);
      harness.manager.submitAnswer('p1', '火山');
      const correctMessages = harness.sends.filter(
        (item) => item.type === MessageType.AnswerCorrect,
      );
      expect(correctMessages).toHaveLength(1);
      expect(correctMessages[0]?.playerId).toBe('p1');
    });

    it('除画师外全部猜中时提前结束本轮', async () => {
      await driveToDrawing(harness); // 画师 p3，可猜者 p1 p2
      harness.manager.submitAnswer('p1', '火山');
      harness.manager.submitAnswer('p2', '火山');
      expect(harness.state.phase).toBe(GamePhase.ROUND_RESULT);

      const resultMessage = harness.broadcasts.find(
        (item) => item.type === MessageType.ScoreRoundResult,
      );
      const payload = resultMessage?.payload as {
        data?: { reason?: string; artistScore?: number; word?: string };
      };
      expect(payload?.data?.reason).toBe('ALL_GUESSED');
      // 2 人猜中 → 画师 40 分
      expect(payload?.data?.artistScore).toBe(40);
      expect(harness.state.players.get('p3')?.score).toBe(40);
    });

    it('绘画超时未猜中时正常结算，画师不加分', async () => {
      await driveToDrawing(harness);
      harness.clock.advance(harness.settings.drawingDurationMs);

      expect(harness.state.phase).toBe(GamePhase.ROUND_RESULT);
      const resultMessage = harness.broadcasts.find(
        (item) => item.type === MessageType.ScoreRoundResult,
      );
      const payload = resultMessage?.payload as { data?: { reason?: string; artistScore?: number } };
      expect(payload?.data?.reason).toBe('NORMAL');
      expect(payload?.data?.artistScore).toBe(0);
      expect(harness.state.players.get('p3')?.score).toBe(0);
    });
  });

  describe('轮次推进与结束', () => {
    it('ROUND_RESULT 超时后进入下一轮', async () => {
      await driveToDrawing(harness);
      harness.clock.advance(harness.settings.drawingDurationMs); // → ROUND_RESULT
      harness.clock.advance(harness.settings.roundResultDurationMs); // → NEXT_ROUND
      expect(harness.state.phase).toBe(GamePhase.NEXT_ROUND);
    });

    it('最后一轮结束后进入 GAME_FINISHED 并广播排名', async () => {
      await driveToDrawing(harness);
      harness.manager.submitAnswer('p1', '火山');
      harness.manager.submitAnswer('p2', '火山'); // 全部猜中，立即结算
      expect(harness.state.phase).toBe(GamePhase.ROUND_RESULT);

      // ROUND_RESULT → NEXT_ROUND → VOLUNTEER
      harness.clock.advance(harness.settings.roundResultDurationMs);
      harness.clock.advance(2_000); // NEXT_ROUND_DURATION_MS
      expect(harness.state.roundNumber).toBe(2);
      expect(harness.state.phase).toBe(GamePhase.VOLUNTEER);

      // 第二轮：p1 已担任过？未担任，仍可被选。走完流程
      harness.manager.registerVolunteer('p2');
      harness.clock.advance(harness.settings.volunteerDurationMs);
      await vi.waitFor(() => expect(harness.state.phase).toBe(GamePhase.WORD_SELECTION));
      await vi.waitFor(() => expect(harness.sends.length).toBeGreaterThan(1));
      harness.manager.selectWord('p2', '彩虹');
      harness.clock.advance(harness.settings.drawingDurationMs);
      harness.clock.advance(harness.settings.roundResultDurationMs);

      expect(harness.state.phase).toBe(GamePhase.GAME_FINISHED);
      const finalMessage = harness.broadcasts.find(
        (item) => item.type === MessageType.ScoreFinalResult,
      );
      const payload = finalMessage?.payload as {
        data?: { ranking?: { nickname: string; score: number; rank: number }[] };
      };
      expect(payload?.data?.ranking?.[0]?.nickname).toBe('甲');
      expect(payload?.data?.ranking?.[0]?.rank).toBe(1);
    });

    it('画师在绘画阶段离开时提前结算且画师不加分', async () => {
      await driveToDrawing(harness);
      harness.manager.submitAnswer('p1', '火山');
      harness.manager.handlePlayerLeave('p3');

      expect(harness.state.phase).toBe(GamePhase.ROUND_RESULT);
      const resultMessage = harness.broadcasts.find(
        (item) => item.type === MessageType.ScoreRoundResult,
      );
      const payload = resultMessage?.payload as {
        data?: { reason?: string; artistNickname?: string };
      };
      expect(payload?.data?.reason).toBe('ARTIST_LEFT');
      // 结算需要展示画师昵称，清理 artistId 之前必须已写入 payload
      expect(payload?.data?.artistNickname).toBe('丙');
      expect(harness.state.artistId).toBe('');
    });

    it('离开玩家会从报名列表移除', () => {
      harness.manager.startGame();
      harness.clock.advance(2_000);
      harness.manager.registerVolunteer('p1');
      harness.manager.handlePlayerLeave('p1');
      expect(Array.from(harness.state.volunteers)).toEqual([]);
    });
  });

  describe('超时兜底', () => {
    it('选词超时自动采用第一个候选词', async () => {
      await driveToWordSelection(harness, 'p3');
      harness.clock.advance(harness.settings.wordSelectionDurationMs);
      await vi.waitFor(() => expect(harness.state.phase).toBe(GamePhase.DRAWING));
      expect(harness.state.wordLength).toBeGreaterThan(0);
    });

    it('无人报名时仍能自动选出画师', async () => {
      harness.manager.startGame();
      harness.clock.advance(2_000); // → VOLUNTEER
      harness.clock.advance(harness.settings.volunteerDurationMs); // 无人报名
      await vi.waitFor(() => expect(harness.state.phase).toBe(GamePhase.WORD_SELECTION));
      expect(harness.state.artistId).not.toBe('');
      expect(['p1', 'p2', 'p3']).toContain(harness.state.artistId);
    });

    it('所有在线玩家都当过画师后重置轮换记录', async () => {
      harness.manager.startGame();
      // 模拟三个人都已担任过画师（startGame 会先清零，所以在之后手动置位）
      for (const player of harness.state.players.values()) {
        player.hasDrawn = true;
      }
      harness.clock.advance(2_000); // → VOLUNTEER
      harness.clock.advance(harness.settings.volunteerDurationMs);
      await vi.waitFor(() => expect(harness.state.phase).toBe(GamePhase.WORD_SELECTION));

      // 轮换被重置后，只有本轮画师为 true
      const drawnPlayers = Array.from(harness.state.players.values()).filter(
        (player) => player.hasDrawn,
      );
      expect(drawnPlayers).toHaveLength(1);
      expect(drawnPlayers[0]?.id).toBe(harness.state.artistId);
    });
  });

  it('dispose 后不再推进阶段', async () => {
    harness.manager.startGame();
    harness.manager.dispose();
    harness.clock.advance(10_000);
    expect(harness.state.phase).toBe(GamePhase.STARTING);
  });
});
