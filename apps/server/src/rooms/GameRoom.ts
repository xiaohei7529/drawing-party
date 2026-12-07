/**
 * 游戏房间（P1：用户与房间系统）。
 *
 * 职责边界：
 * - 连接生命周期：加入 / 离开 / 重连 / 房主转移
 * - 房间配置：房主修改、阶段守卫
 * - 状态同步：只通过 GameState 与标准消息广播
 * - 游戏玩法（报名/选词/绘画/猜词）由后续 P2+ 的 GameManager 承担
 */
import colyseus from 'colyseus';
import type { Client } from 'colyseus';
import { ErrorCode, GamePhase } from '@drawing-party/constants';
import type {
  GameStartedPayload,
  HostChangedPayload,
  JoinRoomPayload,
  RoomInfoResult,
  UpdateSettingsPayload,
} from '@drawing-party/protocol';
import { MessageType } from '@drawing-party/protocol';
import { generateUniqueRoomCode } from '@drawing-party/shared';
import { logger } from '../logger';
import { AppError } from '../errors/AppError';
import { buildErrorResponse, buildResponse } from '../protocol/response';
import { hashPassword, verifyPassword } from '../security/password';
import { GameState } from './schema/GameState';
import { PlayerState } from './schema/PlayerState';
import { serializeRoomInfo } from './room-serializer';
import { createDefaultRoomSettings, mergeRoomSettings } from './room-settings';
import type { RoomMetadata } from './room-metadata';
import {
  checkCanStart,
  findOfflineDuplicates,
  pickNextHost,
  type RoomRulePlayer,
} from './room-rules';
import { createColyseusClock } from '../game/colyseus-clock';
import { GameManager, type GameManagerHost } from '../game/GameManager';

// colyseus 0.15 以 CJS 发布，Node ESM 无法解析其具名导出，改用默认导入后解构。
const { Room } = colyseus;

/** 创建房间时的初始选项 */
export interface CreateRoomOptions {
  nickname: string;
  /** 明文密码，仅在 onCreate 中立即哈希，绝不落库或进同步状态。 */
  password?: string;
}

export type JoinOptions = JoinRoomPayload;

/** 同一 session 的重复加入视为重连的宽限时间（秒） */
const RECONNECTION_SECONDS = 60;

export class GameRoom extends Room<GameState> {
  override maxClients = 20;

  /** 房间密码哈希（不进入同步状态） */
  private passwordHash = '';

  /** 游戏流程管理器（P2） */
  private gameManager: GameManager | null = null;

  /** 房间号 -> 避免重复生成 */
  private static readonly usedCodes = new Set<string>();

  override async onCreate(options: CreateRoomOptions): Promise<void> {
    this.setState(new GameState());

    const settings = createDefaultRoomSettings();
    this.maxClients = settings.maxPlayers;
    this.state.settings.minPlayers = settings.minPlayers;
    this.state.settings.maxPlayers = settings.maxPlayers;
    this.state.settings.totalRounds = settings.totalRounds;
    this.state.settings.volunteerDurationMs = settings.volunteerDurationMs;
    this.state.settings.wordSelectionDurationMs = settings.wordSelectionDurationMs;
    this.state.settings.drawingDurationMs = settings.drawingDurationMs;
    this.state.settings.roundResultDurationMs = settings.roundResultDurationMs;

    this.state.phase = GamePhase.WAITING;
    const plainPassword = options.password?.trim() ?? '';
    this.passwordHash = plainPassword.length > 0 ? await hashPassword(plainPassword) : '';
    this.state.hasPassword = this.passwordHash.length > 0;

    // 房间号由服务端生成，禁止客户端指定，避免撞号与伪造。
    const code = generateUniqueRoomCode(GameRoom.usedCodes);
    GameRoom.usedCodes.add(code);
    this.state.code = code;

    this.setMetadata({
      code,
      hasPassword: this.state.hasPassword,
      phase: this.state.phase,
    } satisfies RoomMetadata).catch((error: unknown) => {
      logger.error({ error, roomId: this.roomId }, '设置房间元数据失败');
    });

    this.registerHandlers();
    this.gameManager = new GameManager(this.createGameHost());

    logger.info({ roomId: this.roomId, code }, 'GameRoom 已创建');
  }

  // ---------------------------------------------------------------- 生命周期

  override async onAuth(
    _client: Client,
    options: JoinOptions,
  ): Promise<{ nickname: string }> {
    const nickname = options.nickname?.trim();
    if (!nickname) {
      throw new AppError(ErrorCode.INVALID_PAYLOAD, '昵称不能为空');
    }
    if (nickname.length > 20) {
      throw new AppError(ErrorCode.INVALID_PAYLOAD, '昵称最长 20 个字符');
    }

    // 房间密码校验：仅在有密码且非首位加入者时生效
    if (this.state.hasPassword && this.state.players.size > 0) {
      if (!options.password) {
        throw new AppError(ErrorCode.ROOM_PASSWORD_REQUIRED);
      }
      const matched = await verifyPassword(options.password, this.passwordHash);
      if (!matched) {
        throw new AppError(ErrorCode.ROOM_PASSWORD_INVALID);
      }
    }

    return { nickname };
  }

  override onJoin(client: Client, _options: JoinOptions, auth?: { nickname: string }): void {
    const player = new PlayerState();
    player.id = client.sessionId;
    player.nickname = auth?.nickname ?? `玩家-${client.sessionId.slice(0, 4)}`;
    player.online = true;
    player.ready = false;
    player.score = 0;

    // 同一个昵称的离线残留（刷新页面或换标签页重进）先清掉：
    // 旧连接在重连宽限期内还挂在房间里，直接新增会让同一个人出现两次。
    this.removeOfflineDuplicate(player.nickname);

    const isFirstPlayer = this.state.players.size === 0;
    if (isFirstPlayer) {
      player.isHost = true;
      player.ready = true;
      this.state.hostId = client.sessionId;
    }

    this.state.players.set(client.sessionId, player);
    this.bumpVersion();

    // 新加入者收到完整房间信息
    client.send(
      MessageType.RoomInfo,
      buildResponse<RoomInfoResult>(MessageType.RoomInfo, {
        data: serializeRoomInfo(this.state, this.roomId),
      }),
    );

    // 广播玩家加入
    this.broadcast(
      MessageType.RoomPlayerJoined,
      buildResponse(MessageType.RoomPlayerJoined, {
        data: {
          playerId: client.sessionId,
          nickname: player.nickname,
          playerCount: this.state.players.size,
        },
      }),
    );

    logger.info(
      { roomId: this.roomId, playerId: client.sessionId, playerCount: this.state.players.size },
      '玩家加入',
    );
  }

  override async onLeave(client: Client, consented?: boolean): Promise<void> {
    const leavingPlayer = this.state.players.get(client.sessionId);

    // 非主动退出：允许短暂重连，期间保留玩家与积分
    if (consented !== true && leavingPlayer) {
      leavingPlayer.online = false;
      this.bumpVersion();
      try {
        await this.allowReconnection(client, RECONNECTION_SECONDS);
        leavingPlayer.online = true;
        this.bumpVersion();
        logger.info({ roomId: this.roomId, playerId: client.sessionId }, '玩家重连');
        return;
      } catch {
        logger.info({ roomId: this.roomId, playerId: client.sessionId }, '重连超时，移除玩家');
      }
    }

    this.removePlayer(client.sessionId);
  }

  override onDispose(): void {
    this.gameManager?.dispose();
    this.gameManager = null;
    GameRoom.usedCodes.delete(this.state.code);
    logger.info({ roomId: this.roomId, code: this.state.code }, 'GameRoom 已销毁');
  }

  // ---------------------------------------------------------------- 消息处理

  private registerHandlers(): void {
    this.onMessage(MessageType.RoomInfo, (client: Client) => {
      client.send(
        MessageType.RoomInfo,
        buildResponse<RoomInfoResult>(MessageType.RoomInfo, {
          data: serializeRoomInfo(this.state, this.roomId),
        }),
      );
    });

    this.onMessage(MessageType.PlayerReady, (client: Client) => {
      this.handleReady(client, true);
    });

    this.onMessage(MessageType.PlayerUnready, (client: Client) => {
      this.handleReady(client, false);
    });

    this.onMessage(MessageType.RoomSettingsUpdate, (client: Client, payload: UpdateSettingsPayload) => {
      this.handleUpdateSettings(client, payload);
    });

    this.onMessage(MessageType.GameStart, (client: Client) => {
      this.handleStartGame(client);
    });

    this.onMessage(MessageType.GameVolunteer, (client: Client) => {
      this.runGameAction(client, MessageType.GameVolunteerList, () =>
        this.gameManager?.registerVolunteer(client.sessionId),
      );
    });

    this.onMessage(MessageType.GameVolunteerCancel, (client: Client) => {
      this.runGameAction(client, MessageType.GameVolunteerList, () =>
        this.gameManager?.cancelVolunteer(client.sessionId),
      );
    });

    this.onMessage(MessageType.GameWordSelect, (client: Client, payload: { word?: string }) => {
      this.runGameAction(client, MessageType.GameWordSelected, () =>
        this.gameManager?.selectWord(client.sessionId, String(payload?.word ?? '')),
      );
    });

    this.onMessage(MessageType.AnswerSubmit, (client: Client, payload: { answer?: string }) => {
      this.runGameAction(client, MessageType.AnswerWrong, () =>
        this.gameManager?.submitAnswer(client.sessionId, String(payload?.answer ?? '')),
      );
    });

    this.onMessage(MessageType.RoomLeave, (client: Client) => {
      client.leave(4000);
    });

    // P0 心跳保留，便于连通性检查
    this.onMessage('ping', (client: Client) => {
      client.send(MessageType.SystemNotice, { pong: Date.now(), serverTime: Date.now() });
    });
  }

  private handleReady(client: Client, ready: boolean): void {
    const player = this.state.players.get(client.sessionId);
    if (!player) {
      this.sendError(client, MessageType.PlayerStatus, ErrorCode.UNAUTHORIZED);
      return;
    }
    // 房主始终保持已准备
    player.ready = player.isHost ? true : ready;
    this.bumpVersion();
    this.broadcast(
      MessageType.PlayerStatus,
      buildResponse(MessageType.PlayerStatus, {
        data: { playerId: player.id, ready: player.ready },
      }),
    );
  }

  private handleUpdateSettings(client: Client, payload: UpdateSettingsPayload): void {
    if (this.state.hostId !== client.sessionId) {
      this.sendError(client, MessageType.RoomSettingsChanged, ErrorCode.NOT_HOST);
      return;
    }
    if (this.state.phase !== GamePhase.WAITING) {
      this.sendError(client, MessageType.RoomSettingsChanged, ErrorCode.INVALID_PHASE);
      return;
    }

    try {
      const merged = mergeRoomSettings(
        {
          minPlayers: this.state.settings.minPlayers,
          maxPlayers: this.state.settings.maxPlayers,
          totalRounds: this.state.settings.totalRounds,
          volunteerDurationMs: this.state.settings.volunteerDurationMs,
          wordSelectionDurationMs: this.state.settings.wordSelectionDurationMs,
          drawingDurationMs: this.state.settings.drawingDurationMs,
          roundResultDurationMs: this.state.settings.roundResultDurationMs,
        },
        payload,
      );

      this.state.settings.totalRounds = merged.totalRounds;
      this.state.settings.volunteerDurationMs = merged.volunteerDurationMs;
      this.state.settings.wordSelectionDurationMs = merged.wordSelectionDurationMs;
      this.state.settings.drawingDurationMs = merged.drawingDurationMs;
      this.state.settings.roundResultDurationMs = merged.roundResultDurationMs;
      this.bumpVersion();

      this.broadcast(
        MessageType.RoomSettingsChanged,
        buildResponse(MessageType.RoomSettingsChanged, {
          data: { settings: serializeRoomInfo(this.state, this.roomId).settings },
        }),
      );
      logger.info({ roomId: this.roomId, playerId: client.sessionId }, '房间配置已更新');
    } catch (error) {
      const appError =
        error instanceof AppError
          ? error
          : new AppError(ErrorCode.UNKNOWN, '房间配置更新失败');
      this.sendError(client, MessageType.RoomSettingsChanged, appError.code, appError.message);
    }
  }

  private handleStartGame(client: Client): void {
    if (this.state.hostId !== client.sessionId) {
      this.sendError(client, MessageType.GameStarted, ErrorCode.NOT_HOST);
      return;
    }

    const verdict = checkCanStart({
      phase: this.state.phase,
      minPlayers: this.state.settings.minPlayers,
      players: this.collectRulePlayers(),
    });
    if (!verdict.ok) {
      this.sendError(client, MessageType.GameStarted, verdict.code, verdict.message);
      return;
    }

    try {
      this.gameManager?.startGame();
      this.updateMetadataPhase();

      this.broadcast(
        MessageType.GameStarted,
        buildResponse<GameStartedPayload>(MessageType.GameStarted, {
          data: { roomId: this.roomId, code: this.state.code },
        }),
      );
      logger.info({ roomId: this.roomId, playerId: client.sessionId }, '游戏开始');
    } catch (error) {
      this.sendGameError(client, MessageType.GameStarted, error);
    }
  }

  /** 统一执行管理器动作：异常转为标准错误响应，只回给发起者。 */
  private runGameAction(
    client: Client,
    errorType: string,
    action: () => void | undefined,
  ): void {
    try {
      action();
    } catch (error) {
      this.sendGameError(client, errorType, error);
    }
  }

  private sendGameError(client: Client, type: string, error: unknown): void {
    const appError =
      error instanceof AppError ? error : new AppError(ErrorCode.UNKNOWN, '操作失败');
    this.sendError(client, type, appError.code, appError.message);
  }

  /** 构造管理器所需的外部依赖（只暴露必要能力，避免管理器直接触碰 Room）。 */
  private createGameHost(): GameManagerHost {
    return {
      getState: () => this.state,
      getSettings: () => ({
        minPlayers: this.state.settings.minPlayers,
        maxPlayers: this.state.settings.maxPlayers,
        totalRounds: this.state.settings.totalRounds,
        volunteerDurationMs: this.state.settings.volunteerDurationMs,
        wordSelectionDurationMs: this.state.settings.wordSelectionDurationMs,
        drawingDurationMs: this.state.settings.drawingDurationMs,
        roundResultDurationMs: this.state.settings.roundResultDurationMs,
      }),
      broadcast: (type: string, payload: unknown) => {
        this.broadcast(type, payload);
        this.syncMetadataPhase();
      },
      sendTo: (playerId: string, type: string, payload: unknown) => {
        const target = this.clients.find((candidate) => candidate.sessionId === playerId);
        target?.send(type, payload);
      },
      clock: createColyseusClock(this.clock),
    };
  }

  /** 阶段变化时同步 metadata，让大厅列表显示正确状态。 */
  private syncMetadataPhase(): void {
    if (this.state.phase === GamePhase.WAITING) {
      return;
    }
    this.updateMetadataPhase();
  }

  // ---------------------------------------------------------------- 内部工具

  /**
   * 清理同名离线玩家。
   *
   * 场景：玩家刷新页面或换标签页重新进入。旧连接走的是 `allowReconnection`
   * 宽限期（60 秒），期间玩家仍以 `online = false` 留在房间里；新连接一进来
   * 就会出现「同一个昵称两个人」。这里在加入前把这类残留移除，让重进等价于换个身份继续。
   *
   * 只清理离线者，不会误伤在线的同名玩家（同一房间允许重名是既有行为）。
   */
  private removeOfflineDuplicate(nickname: string): void {
    const staleIds = findOfflineDuplicates(
      this.collectRulePlayers(),
      (playerId) => this.state.players.get(playerId)?.nickname ?? '',
      nickname,
    );
    for (const staleId of staleIds) {
      logger.info({ roomId: this.roomId, playerId: staleId, nickname }, '清理同名离线残留');
      this.removePlayer(staleId);
    }
  }

  private removePlayer(sessionId: string): void {
    const player = this.state.players.get(sessionId);
    if (!player) {
      return;
    }

    // 通知管理器：清理报名、处理画师离开导致的提前结算
    this.gameManager?.handlePlayerLeave(sessionId);

    this.state.players.delete(sessionId);
    this.bumpVersion();

    if (this.state.hostId === sessionId) {
      this.transferHost();
    }

    this.broadcast(
      MessageType.RoomPlayerLeft,
      buildResponse(MessageType.RoomPlayerLeft, {
        data: {
          playerId: sessionId,
          nickname: player.nickname,
          playerCount: this.state.players.size,
        },
      }),
    );
    logger.info({ roomId: this.roomId, playerId: sessionId }, '玩家离开');
  }

  /** 房主转移：移交给剩余在线玩家中的第一位。 */
  private transferHost(): void {
    const successor = pickNextHost(this.collectRulePlayers(), this.state.hostId);
    if (successor === null) {
      this.state.hostId = '';
      return;
    }
    for (const player of this.state.players.values()) {
      player.isHost = false;
    }
    const nextHostState = this.state.players.get(successor.id);
    if (!nextHostState) {
      this.state.hostId = '';
      return;
    }
    nextHostState.isHost = true;
    nextHostState.ready = true;
    this.state.hostId = nextHostState.id;

    const payload: HostChangedPayload = {
      hostId: nextHostState.id,
      hostNickname: nextHostState.nickname,
    };
    this.broadcast(
      MessageType.RoomHostChanged,
      buildResponse<HostChangedPayload>(MessageType.RoomHostChanged, { data: payload }),
    );
    logger.info({ roomId: this.roomId, hostId: nextHostState.id }, '房主已转移');
  }

  /** 把同步状态映射为纯规则输入。 */
  private collectRulePlayers(): RoomRulePlayer[] {
    return Array.from(this.state.players.values()).map((player) => ({
      id: player.id,
      online: player.online,
      isHost: player.isHost,
      ready: player.ready,
    }));
  }

  private bumpVersion(): void {
    this.state.serverVersion += 1;
  }

  private updateMetadataPhase(): void {
    this.setMetadata({
      code: this.state.code,
      hasPassword: this.state.hasPassword,
      phase: this.state.phase,
    } satisfies RoomMetadata).catch((error: unknown) => {
      logger.error({ error, roomId: this.roomId }, '更新房间元数据失败');
    });
  }

  private sendError(
    client: Client,
    type: string,
    code: ErrorCode,
    message?: string,
  ): void {
    client.send(type, buildErrorResponse(type, code, message));
  }
}
