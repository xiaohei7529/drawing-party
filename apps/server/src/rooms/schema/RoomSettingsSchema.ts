/**
 * 房间配置状态（同步给前端展示，房主可修改）。
 */
import { Schema, type } from '@colyseus/schema';
import { DEFAULT_ROOM_SETTINGS, type RoomSettings } from '@drawing-party/constants';

export class RoomSettingsSchema extends Schema implements RoomSettings {
  @type('number') minPlayers: number = DEFAULT_ROOM_SETTINGS.minPlayers;
  @type('number') maxPlayers: number = DEFAULT_ROOM_SETTINGS.maxPlayers;
  @type('number') totalRounds: number = DEFAULT_ROOM_SETTINGS.totalRounds;
  @type('number') volunteerDurationMs: number = DEFAULT_ROOM_SETTINGS.volunteerDurationMs;
  @type('number') wordSelectionDurationMs: number = DEFAULT_ROOM_SETTINGS.wordSelectionDurationMs;
  @type('number') drawingDurationMs: number = DEFAULT_ROOM_SETTINGS.drawingDurationMs;
  @type('number') roundResultDurationMs: number = DEFAULT_ROOM_SETTINGS.roundResultDurationMs;
}
