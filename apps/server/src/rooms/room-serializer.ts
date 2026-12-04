/**
 * 房间状态 -> 协议 DTO 序列化。
 * 只输出公开字段，绝不包含房间密码哈希。
 */
import type { PlayerSummary, RoomInfoResult, RoomSettingsPayload } from '@drawing-party/protocol';
import type { GameState } from './schema/GameState';
import type { PlayerState } from './schema/PlayerState';

export function serializePlayer(player: PlayerState): PlayerSummary {
  return {
    id: player.id,
    nickname: player.nickname,
    isHost: player.isHost,
    ready: player.ready,
    online: player.online,
    score: player.score,
  };
}

export function serializeSettings(state: GameState): RoomSettingsPayload {
  return {
    minPlayers: state.settings.minPlayers,
    maxPlayers: state.settings.maxPlayers,
    totalRounds: state.settings.totalRounds,
    volunteerDurationMs: state.settings.volunteerDurationMs,
    wordSelectionDurationMs: state.settings.wordSelectionDurationMs,
    drawingDurationMs: state.settings.drawingDurationMs,
    roundResultDurationMs: state.settings.roundResultDurationMs,
  };
}

export function serializeRoomInfo(state: GameState, roomId: string): RoomInfoResult {
  return {
    roomId,
    code: state.code,
    phase: state.phase,
    hostId: state.hostId,
    hasPassword: state.hasPassword,
    settings: serializeSettings(state),
    players: Array.from(state.players.values()).map(serializePlayer),
  };
}
