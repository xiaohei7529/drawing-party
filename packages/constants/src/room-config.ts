/**
 * 房间默认配置与规则常量，取自正式产品需求文档 4.1。
 */
export interface RoomSettings {
  minPlayers: number;
  maxPlayers: number;
  totalRounds: number;
  volunteerDurationMs: number;
  wordSelectionDurationMs: number;
  drawingDurationMs: number;
  roundResultDurationMs: number;
}

export const DEFAULT_ROOM_SETTINGS: Readonly<RoomSettings> = Object.freeze({
  minPlayers: 2,
  maxPlayers: 20,
  totalRounds: 10,
  volunteerDurationMs: 8_000,
  wordSelectionDurationMs: 10_000,
  drawingDurationMs: 60_000,
  roundResultDurationMs: 5_000,
});

/** 房间号长度 */
export const ROOM_CODE_LENGTH = 6;

/** 画师可选候选词数量（三选一） */
export const WORD_OPTION_COUNT = 3;

/** 开局倒计时时长（STARTING 阶段） */
export const STARTING_DURATION_MS = 2_000;

/** 轮次间隔时长（NEXT_ROUND 阶段） */
export const NEXT_ROUND_DURATION_MS = 2_000;

/** 房主可调整配置的取值范围，供服务端校验与前端输入约束共享。 */
export const ROOM_SETTINGS_LIMITS = Object.freeze({
  totalRounds: { min: 1, max: 30 },
  volunteerDurationMs: { min: 3_000, max: 30_000 },
  wordSelectionDurationMs: { min: 5_000, max: 30_000 },
  drawingDurationMs: { min: 10_000, max: 300_000 },
  roundResultDurationMs: { min: 3_000, max: 15_000 },
});
