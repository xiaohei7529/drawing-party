/**
 * 游戏流程管理器（P2）。
 *
 * 设计要点：
 * - 所有阶段切换只经 `transitionTo()` 一个入口，切换时统一清理上一阶段定时器。
 * - 玩法逻辑集中在此，Room 只负责连接、转发消息与广播。
 * - 时间与副作用（广播、发送、定时）通过注入的 host/clock 提供，便于单测。
 * - 正确答案 `currentWord` 只存在于管理器私有字段，绝不写入同步状态。
 */
import {
  ARTIST_SCORE_PER_GUESS,
  calcGuesserScore,
  ErrorCode,
  GamePhase,
  NEXT_ROUND_DURATION_MS,
  STARTING_DURATION_MS,
  WORD_OPTION_COUNT,
  type RoomSettings,
} from '@drawing-party/constants';
import type {
  AnswerCorrectPayload,
  ArtistSelectedPayload,
  FinalResultPayload,
  GamePhaseChangedPayload,
  PlayerGuessedPayload,
  RoundResultPayload,
  RoundScoreEntryPayload,
  VolunteerListPayload,
  WordOptionsPayload,
  WordSelectedPayload,
} from '@drawing-party/protocol';
import { MessageType } from '@drawing-party/protocol';
import { isAnswerCorrect } from '@drawing-party/shared';
import { AppError } from '../errors/AppError';
import { logger } from '../logger';
import type { GameState } from '../rooms/schema/GameState';
import { selectArtist, type ArtistCandidate } from './artist-selection';
import { buildWordMask } from './word-mask';
import { loadWordPool, pickWordOptions, type WordEntry } from './word-pool';

/** 定时器抽象，便于测试注入假时钟。 */
export interface GameClock {
  now(): number;
  schedule(delayMs: number, callback: () => void): () => void;
}

/** 管理器对外部世界的依赖。 */
export interface GameManagerHost {
  getState(): GameState;
  getSettings(): RoomSettings;
  broadcast(type: string, payload: unknown): void;
  sendTo(playerId: string, type: string, payload: unknown): void;
  clock: GameClock;
}

/** 本轮结束原因 */
export type RoundEndReason = 'NORMAL' | 'ALL_GUESSED' | 'ARTIST_LEFT';

export class GameManager {
  private readonly host: GameManagerHost;

  /** 正确答案与别名，仅服务端持有 */
  private currentWord = '';
  private currentAliases: readonly string[] = [];
  private wordOptions: WordEntry[] = [];

  /** 本轮得分明细（用于结算） */
  private roundEntries: RoundScoreEntryPayload[] = [];

  /** 当前阶段定时器取消函数 */
  private cancelPhaseTimer: (() => void) | null = null;

  private disposed = false;

  constructor(host: GameManagerHost) {
    this.host = host;
  }

  // ------------------------------------------------------------ 生命周期

  /** 开始整局游戏（由房主触发）。 */
  startGame(): void {
    const state = this.host.getState();
    if (state.phase !== GamePhase.WAITING) {
      throw new AppError(ErrorCode.INVALID_PHASE, '当前阶段不允许开始游戏');
    }
    const settings = this.host.getSettings();
    if (state.players.size < settings.minPlayers) {
      throw new AppError(ErrorCode.NOT_ENOUGH_PLAYERS);
    }

    state.totalRounds = settings.totalRounds;
    state.roundNumber = 1;
    this.resetAllPlayersForNewGame();
    this.bumpVersion();

    this.transitionTo(GamePhase.STARTING, STARTING_DURATION_MS, () => {
      this.startVolunteerPhase();
    });
    logger.info({ roundNumber: state.roundNumber }, '游戏开始');
  }

  /** 玩家报名成为画师。 */
  registerVolunteer(playerId: string): void {
    const state = this.host.getState();
    this.assertPhase(GamePhase.VOLUNTEER, '当前不在报名阶段');
    if (state.artistId === playerId) {
      return;
    }
    if (!state.volunteers.includes(playerId)) {
      state.volunteers.push(playerId);
      this.bumpVersion();
      this.broadcastVolunteerList();
    }
  }

  /** 取消报名。 */
  cancelVolunteer(playerId: string): void {
    const state = this.host.getState();
    this.assertPhase(GamePhase.VOLUNTEER, '当前不在报名阶段');
    const index = state.volunteers.indexOf(playerId);
    if (index >= 0) {
      state.volunteers.splice(index, 1);
      this.bumpVersion();
      this.broadcastVolunteerList();
    }
  }

  /** 画师选词。 */
  selectWord(playerId: string, word: string): void {
    const state = this.host.getState();
    this.assertPhase(GamePhase.WORD_SELECTION, '当前不在选词阶段');
    if (state.artistId !== playerId) {
      throw new AppError(ErrorCode.NOT_ARTIST);
    }

    const chosen = this.wordOptions.find((option) => option.word === word);
    if (!chosen) {
      throw new AppError(ErrorCode.INVALID_PAYLOAD, '该词语不在候选列表中');
    }

    this.beginDrawing(chosen);
  }

  /** 提交猜词。 */
  submitAnswer(playerId: string, rawAnswer: string): void {
    const state = this.host.getState();
    this.assertPhase(GamePhase.DRAWING, '当前不在猜词阶段');

    const player = state.players.get(playerId);
    if (!player) {
      throw new AppError(ErrorCode.UNAUTHORIZED);
    }
    if (state.artistId === playerId) {
      throw new AppError(ErrorCode.NOT_ARTIST, '画师不能猜自己的词');
    }
    if (player.guessedThisRound) {
      throw new AppError(ErrorCode.ALREADY_GUESSED);
    }

    const answer = rawAnswer.trim();
    if (answer.length === 0) {
      throw new AppError(ErrorCode.INVALID_PAYLOAD, '答案不能为空');
    }
    if (!isAnswerCorrect(answer, this.currentWord, this.currentAliases)) {
      // 猜错也要给发起者一个回执，否则玩家无法区分"猜错"与"消息丢失"。
      this.host.sendTo(playerId, MessageType.AnswerWrong, {
        type: MessageType.AnswerWrong,
        code: ErrorCode.OK,
        message: '答案不正确',
        data: { answer },
        serverTime: this.host.clock.now(),
      });
      return;
    }

    const rank = state.guessedCount + 1;
    const gained = calcGuesserScore(rank);
    player.guessedThisRound = true;
    player.guessRank = rank;
    player.score += gained;
    state.guessedCount = rank;

    this.roundEntries.push({
      playerId,
      nickname: player.nickname,
      rank,
      gained,
      totalScore: player.score,
    });

    const correctPayload: AnswerCorrectPayload = {
      rank,
      gained,
      totalScore: player.score,
      word: this.currentWord,
    };
    this.host.sendTo(playerId, MessageType.AnswerCorrect, {
      type: MessageType.AnswerCorrect,
      code: ErrorCode.OK,
      message: 'ok',
      data: correctPayload,
      serverTime: this.host.clock.now(),
    });

    const guessedPayload: PlayerGuessedPayload = {
      playerId,
      nickname: player.nickname,
      rank,
      guessedCount: state.guessedCount,
      totalGuessers: this.countGuessers(),
    };
    this.host.broadcast(MessageType.AnswerPlayerGuessed, {
      type: MessageType.AnswerPlayerGuessed,
      code: ErrorCode.OK,
      message: 'ok',
      data: guessedPayload,
      serverTime: this.host.clock.now(),
    });

    this.bumpVersion();
    logger.info({ playerId, rank, gained }, '玩家猜中');

    // 除画师外全部猜中，提前结束本轮
    if (this.countGuessers() >= this.countGuessable()) {
      this.finishRound('ALL_GUESSED');
    }
  }

  /** 玩家离开时清理其报名与画师身份。 */
  handlePlayerLeave(playerId: string): void {
    const state = this.host.getState();
    const index = state.volunteers.indexOf(playerId);
    if (index >= 0) {
      state.volunteers.splice(index, 1);
    }

    if (state.artistId === playerId) {
      const roundInProgress =
        state.phase === GamePhase.WORD_SELECTION || state.phase === GamePhase.DRAWING;
      if (roundInProgress) {
        logger.info({ playerId }, '画师离开，提前结束本轮');
        // 先结算再清空：结算 payload 需要画师昵称，否则本轮结果显示成空名字。
        this.finishRound('ARTIST_LEFT');
      }
      state.artistId = '';
    }
  }

  /** 中止整局（房主中止或房间销毁）。 */
  abort(): void {
    this.clearPhaseTimer();
    const state = this.host.getState();
    state.phase = GamePhase.ABORTED;
    this.bumpVersion();
  }

  dispose(): void {
    this.disposed = true;
    this.clearPhaseTimer();
    this.currentWord = '';
    this.currentAliases = [];
    this.wordOptions = [];
    this.roundEntries = [];
  }

  // ------------------------------------------------------------ 阶段推进

  private startVolunteerPhase(): void {
    if (this.disposed) {
      return;
    }
    const state = this.host.getState();
    const settings = this.host.getSettings();

    state.volunteers.splice(0, state.volunteers.length);
    state.artistId = '';
    this.bumpVersion();

    this.transitionTo(GamePhase.VOLUNTEER, settings.volunteerDurationMs, () => {
      this.startWordSelection();
    });
    this.broadcastVolunteerList();
  }

  private async startWordSelection(): Promise<void> {
    if (this.disposed) {
      return;
    }
    const state = this.host.getState();
    const settings = this.host.getSettings();

    // 所有在线玩家都当过一次画师后重置轮换记录，避免长局里排序固化。
    this.resetDrawnCycleIfExhausted();

    const artistId = selectArtist({
      candidates: this.collectCandidates(),
      volunteerIds: Array.from(state.volunteers),
    });

    if (artistId === null) {
      logger.warn('无在线玩家可选画师，中止本局');
      this.abort();
      return;
    }

    const artist = state.players.get(artistId);
    if (!artist) {
      this.abort();
      return;
    }

    artist.hasDrawn = true;
    state.artistId = artistId;
    this.resetRoundGuesses();
    this.bumpVersion();

    const artistPayload: ArtistSelectedPayload = {
      artistId,
      artistNickname: artist.nickname,
      roundNumber: state.roundNumber,
    };
    this.host.broadcast(MessageType.GameArtistSelected, {
      type: MessageType.GameArtistSelected,
      code: ErrorCode.OK,
      message: 'ok',
      data: artistPayload,
      serverTime: this.host.clock.now(),
    });

    const pool = await loadWordPool();
    this.wordOptions = pickWordOptions(pool, WORD_OPTION_COUNT);
    if (this.wordOptions.length === 0) {
      logger.error('词库为空，无法进入选词阶段');
      this.abort();
      return;
    }
    if (this.disposed) {
      return;
    }

    this.transitionTo(GamePhase.WORD_SELECTION, settings.wordSelectionDurationMs, () => {
      // 超时未选：自动取第一个候选词，保证流程不卡死
      const fallback = this.wordOptions[0];
      if (fallback) {
        this.beginDrawing(fallback);
      }
    });

    const optionsPayload: WordOptionsPayload = {
      options: this.wordOptions.map((option) => option.word),
      endsAt: state.phaseEndsAt,
    };
    this.host.sendTo(artistId, MessageType.GameWordOptions, {
      type: MessageType.GameWordOptions,
      code: ErrorCode.OK,
      message: 'ok',
      data: optionsPayload,
      serverTime: this.host.clock.now(),
    });

    logger.info({ artistId, roundNumber: state.roundNumber }, '画师已选出');
  }

  private beginDrawing(chosen: WordEntry): void {
    if (this.disposed) {
      return;
    }
    const state = this.host.getState();
    const settings = this.host.getSettings();

    this.currentWord = chosen.word;
    this.currentAliases = chosen.aliases;
    this.wordOptions = [];
    this.roundEntries = [];
    state.wordLength = Array.from(chosen.word).length;
    this.resetRoundGuesses();
    this.bumpVersion();

    const wordPayload: WordSelectedPayload = {
      artistId: state.artistId,
      wordMask: buildWordMask(state.wordLength),
      wordLength: state.wordLength,
    };
    this.host.broadcast(MessageType.GameWordSelected, {
      type: MessageType.GameWordSelected,
      code: ErrorCode.OK,
      message: 'ok',
      data: wordPayload,
      serverTime: this.host.clock.now(),
    });

    this.transitionTo(GamePhase.DRAWING, settings.drawingDurationMs, () => {
      this.finishRound('NORMAL');
    });
    logger.info({ wordLength: state.wordLength }, '进入绘画阶段');
  }

  private finishRound(reason: RoundEndReason): void {
    if (this.disposed) {
      return;
    }
    const state = this.host.getState();
    const settings = this.host.getSettings();

    if (state.phase === GamePhase.ROUND_RESULT) {
      return;
    }

    const artist = state.players.get(state.artistId);
    const artistGained = reason === 'ARTIST_LEFT' ? 0 : this.roundEntries.length * ARTIST_SCORE_PER_GUESS;
    if (artist && artistGained > 0) {
      artist.score += artistGained;
    }
    this.bumpVersion();

    const resultPayload: RoundResultPayload = {
      roundNumber: state.roundNumber,
      word: this.currentWord,
      artistId: state.artistId,
      artistNickname: artist?.nickname ?? '',
      artistScore: artistGained,
      entries: [...this.roundEntries],
      reason,
    };
    this.host.broadcast(MessageType.ScoreRoundResult, {
      type: MessageType.ScoreRoundResult,
      code: ErrorCode.OK,
      message: 'ok',
      data: resultPayload,
      serverTime: this.host.clock.now(),
    });

    this.currentWord = '';
    this.currentAliases = [];

    this.transitionTo(GamePhase.ROUND_RESULT, settings.roundResultDurationMs, () => {
      this.advanceRound();
    });
    logger.info({ reason, roundNumber: state.roundNumber }, '本轮结束');
  }

  private advanceRound(): void {
    if (this.disposed) {
      return;
    }
    const state = this.host.getState();

    if (state.roundNumber >= state.totalRounds) {
      this.finishGame();
      return;
    }

    state.roundNumber += 1;
    this.bumpVersion();
    this.transitionTo(GamePhase.NEXT_ROUND, NEXT_ROUND_DURATION_MS, () => {
      this.startVolunteerPhase();
    });
  }

  private finishGame(): void {
    if (this.disposed) {
      return;
    }
    const state = this.host.getState();

    const ranking = Array.from(state.players.values())
      .sort((left, right) => right.score - left.score)
      .map((player, index) => ({
        playerId: player.id,
        nickname: player.nickname,
        score: player.score,
        rank: index + 1,
      }));

    state.phase = GamePhase.GAME_FINISHED;
    state.artistId = '';
    state.volunteers.splice(0, state.volunteers.length);
    this.bumpVersion();

    const finalPayload: FinalResultPayload = { ranking };
    this.host.broadcast(MessageType.ScoreFinalResult, {
      type: MessageType.ScoreFinalResult,
      code: ErrorCode.OK,
      message: 'ok',
      data: finalPayload,
      serverTime: this.host.clock.now(),
    });
    logger.info({ totalRounds: state.totalRounds }, '整局游戏结束');
  }

  // ------------------------------------------------------------ 内部工具

  /** 唯一的阶段切换入口：清理旧定时器 → 写状态 → 广播 → 安排下一阶段。 */
  private transitionTo(
    phase: GamePhase,
    durationMs: number,
    onTimeout: () => void,
  ): void {
    this.clearPhaseTimer();
    const state = this.host.getState();
    const now = this.host.clock.now();

    state.phase = phase;
    state.phaseDurationMs = durationMs;
    state.phaseEndsAt = durationMs > 0 ? now + durationMs : 0;
    this.bumpVersion();

    const payload: GamePhaseChangedPayload = {
      phase,
      roundNumber: state.roundNumber,
      totalRounds: state.totalRounds,
      phaseEndsAt: state.phaseEndsAt,
      phaseDurationMs: durationMs,
    };
    this.host.broadcast(MessageType.GamePhaseChanged, {
      type: MessageType.GamePhaseChanged,
      code: ErrorCode.OK,
      message: 'ok',
      data: payload,
      serverTime: now,
    });

    if (durationMs > 0) {
      this.cancelPhaseTimer = this.host.clock.schedule(durationMs, () => {
        this.cancelPhaseTimer = null;
        onTimeout();
      });
    }
  }

  private clearPhaseTimer(): void {
    if (this.cancelPhaseTimer) {
      this.cancelPhaseTimer();
      this.cancelPhaseTimer = null;
    }
  }

  private collectCandidates(): ArtistCandidate[] {
    const state = this.host.getState();
    return Array.from(state.players.values()).map((player) => ({
      id: player.id,
      online: player.online,
      hasDrawn: player.hasDrawn,
    }));
  }

  private resetAllPlayersForNewGame(): void {
    const state = this.host.getState();
    for (const player of state.players.values()) {
      player.score = 0;
      player.hasDrawn = false;
      player.guessedThisRound = false;
      player.guessRank = 0;
    }
  }

  /**
   * 当所有在线玩家都至少当过一次画师时，重置本轮的「已画过」标记，
   * 让轮换重新开始。否则画师次序会在无人报名后固化成同一批人。
   */
  private resetDrawnCycleIfExhausted(): void {
    const state = this.host.getState();
    const onlinePlayers = Array.from(state.players.values()).filter((player) => player.online);
    if (onlinePlayers.length === 0) {
      return;
    }
    const everyOnlinePlayerHasDrawn = onlinePlayers.every((player) => player.hasDrawn);
    if (!everyOnlinePlayerHasDrawn) {
      return;
    }
    for (const player of onlinePlayers) {
      player.hasDrawn = false;
    }
    logger.info('所有在线玩家都已担任过画师，重置轮换记录');
  }

  private resetRoundGuesses(): void {
    const state = this.host.getState();
    for (const player of state.players.values()) {
      player.guessedThisRound = false;
      player.guessRank = 0;
    }
    state.guessedCount = 0;
    this.roundEntries = [];
  }

  /** 可猜词人数：除画师外的在线玩家。 */
  private countGuessable(): number {
    const state = this.host.getState();
    let count = 0;
    for (const player of state.players.values()) {
      if (player.id !== state.artistId && player.online) {
        count += 1;
      }
    }
    return count;
  }

  private countGuessers(): number {
    const state = this.host.getState();
    let count = 0;
    for (const player of state.players.values()) {
      if (player.guessedThisRound) {
        count += 1;
      }
    }
    return count;
  }

  private broadcastVolunteerList(): void {
    const state = this.host.getState();
    const payload: VolunteerListPayload = {
      volunteers: Array.from(state.volunteers),
      endsAt: state.phaseEndsAt,
    };
    this.host.broadcast(MessageType.GameVolunteerList, {
      type: MessageType.GameVolunteerList,
      code: ErrorCode.OK,
      message: 'ok',
      data: payload,
      serverTime: this.host.clock.now(),
    });
  }

  private assertPhase(expected: GamePhase, message: string): void {
    if (this.host.getState().phase !== expected) {
      throw new AppError(ErrorCode.INVALID_PHASE, message);
    }
  }

  private bumpVersion(): void {
    this.host.getState().serverVersion += 1;
  }
}
