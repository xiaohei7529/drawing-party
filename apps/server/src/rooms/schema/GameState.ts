/**
 * 房间/游戏状态（同步给前端）。P0 仅最小字段，后续阶段扩展。
 */
import { Schema, type, ArraySchema, MapSchema } from '@colyseus/schema';
import { GamePhase } from '@drawing-party/constants';
import { PlayerState } from './PlayerState';
import { RoomSettingsSchema } from './RoomSettingsSchema';

export class GameState extends Schema {
  @type('string') code: string = '';
  @type('string') phase: string = GamePhase.WAITING;
  @type('number') serverVersion: number = 0;
  @type('number') roundNumber: number = 0;
  @type('number') totalRounds: number = 0;
  @type('string') hostId: string = '';
  @type('boolean') hasPassword: boolean = false;

  /** 当前画师（无画师时为空字符串） */
  @type('string') artistId: string = '';
  /** 已报名画师的玩家 id 列表 */
  @type(['string']) volunteers = new ArraySchema<string>();
  /** 当前阶段结束的服务端时间戳，0 表示无倒计时 */
  @type('number') phaseEndsAt: number = 0;
  /** 当前阶段时长（毫秒） */
  @type('number') phaseDurationMs: number = 0;
  /** 本轮词长（用于前端展示占位符，不含答案） */
  @type('number') wordLength: number = 0;
  /** 本轮猜中人数 */
  @type('number') guessedCount: number = 0;

  @type(RoomSettingsSchema) settings = new RoomSettingsSchema();
  @type({ map: PlayerState }) players = new MapSchema<PlayerState>();
}
