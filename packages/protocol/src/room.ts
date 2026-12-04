/**
 * 房间与玩家相关消息 payload 类型（P1）。
 */

/** 创建房间请求 */
export interface CreateRoomPayload {
  nickname: string;
  password?: string;
}

/** 创建房间成功响应数据 */
export interface CreateRoomResult {
  roomId: string;
  code: string;
  hasPassword: boolean;
}

/** 加入房间请求（按房间号或房间 id） */
export interface JoinRoomPayload {
  nickname: string;
  code?: string;
  roomId?: string;
  password?: string;
}

/** 房间摘要（大厅列表项） */
export interface RoomSummary {
  roomId: string;
  code: string;
  playerCount: number;
  maxPlayers: number;
  phase: string;
  hasPassword: boolean;
}

/** 房间列表响应 */
export interface RoomListResult {
  rooms: RoomSummary[];
  totalPlayers: number;
}

/** 玩家摘要（前端渲染用） */
export interface PlayerSummary {
  id: string;
  nickname: string;
  isHost: boolean;
  ready: boolean;
  online: boolean;
  score: number;
}

/** 房间完整信息（加入后 / 请求 room.info 时返回） */
export interface RoomInfoResult {
  roomId: string;
  code: string;
  phase: string;
  hostId: string;
  hasPassword: boolean;
  settings: RoomSettingsPayload;
  players: PlayerSummary[];
}

/** 房间配置 payload */
export interface RoomSettingsPayload {
  minPlayers: number;
  maxPlayers: number;
  totalRounds: number;
  volunteerDurationMs: number;
  wordSelectionDurationMs: number;
  drawingDurationMs: number;
  roundResultDurationMs: number;
}

/** 修改房间配置请求（仅房主） */
export interface UpdateSettingsPayload {
  totalRounds?: number;
  volunteerDurationMs?: number;
  wordSelectionDurationMs?: number;
  drawingDurationMs?: number;
  roundResultDurationMs?: number;
}

/** 房主变更通知 */
export interface HostChangedPayload {
  hostId: string;
  hostNickname: string;
}

/** 游戏开始通知 */
export interface GameStartedPayload {
  roomId: string;
  code: string;
}
