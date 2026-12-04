/**
 * 统一错误码。前端根据 code 做提示与分支处理。
 */
export enum ErrorCode {
  OK = 0,
  UNKNOWN = 1000,
  INVALID_PAYLOAD = 1001,
  UNAUTHORIZED = 1002,
  RATE_LIMITED = 1003,

  ROOM_NOT_FOUND = 2001,
  ROOM_FULL = 2002,
  ROOM_PASSWORD_REQUIRED = 2003,
  ROOM_PASSWORD_INVALID = 2004,
  ROOM_ALREADY_STARTED = 2005,

  NOT_HOST = 3001,
  NOT_ENOUGH_PLAYERS = 3002,
  INVALID_PHASE = 3003,
  NOT_ARTIST = 3004,
  ALREADY_GUESSED = 3005,
  NOT_ALL_READY = 3006,
}

export const ERROR_MESSAGES: Readonly<Record<ErrorCode, string>> = Object.freeze({
  [ErrorCode.OK]: 'ok',
  [ErrorCode.UNKNOWN]: '未知错误',
  [ErrorCode.INVALID_PAYLOAD]: '请求参数无效',
  [ErrorCode.UNAUTHORIZED]: '未授权',
  [ErrorCode.RATE_LIMITED]: '操作过于频繁',
  [ErrorCode.ROOM_NOT_FOUND]: '房间不存在',
  [ErrorCode.ROOM_FULL]: '房间已满',
  [ErrorCode.ROOM_PASSWORD_REQUIRED]: '需要房间密码',
  [ErrorCode.ROOM_PASSWORD_INVALID]: '房间密码错误',
  [ErrorCode.ROOM_ALREADY_STARTED]: '游戏已经开始',
  [ErrorCode.NOT_HOST]: '仅房主可以操作',
  [ErrorCode.NOT_ENOUGH_PLAYERS]: '玩家人数不足',
  [ErrorCode.INVALID_PHASE]: '当前阶段不允许该操作',
  [ErrorCode.NOT_ARTIST]: '仅当前画师可以操作',
  [ErrorCode.ALREADY_GUESSED]: '本轮已猜中',
  [ErrorCode.NOT_ALL_READY]: '所有玩家需准备后才能开始',
});
