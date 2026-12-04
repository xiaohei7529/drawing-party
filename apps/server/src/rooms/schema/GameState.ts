/**
 * 房间/游戏状态（同步给前端）。P0 仅最小字段，后续阶段扩展。
 */
import { Schema, type, MapSchema } from '@colyseus/schema';
import { GamePhase } from '@drawing-party/constants';
import { PlayerState } from './PlayerState';
import { RoomSettingsSchema } from './RoomSettingsSchema';

export class GameState extends Schema {
  @type('string') code: string = '';
  @type('string') phase: string = GamePhase.WAITING;
  @type('number') serverVersion: number = 0;
  @type('number') roundNumber: number = 0;
  @type('string') hostId: string = '';
  @type('boolean') hasPassword: boolean = false;
  @type(RoomSettingsSchema) settings = new RoomSettingsSchema();
  @type({ map: PlayerState }) players = new MapSchema<PlayerState>();
}
