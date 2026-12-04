/**
 * 游戏阶段（服务端权威状态机），与后续开发任务书第二部分 2.4 一致。
 */
export enum GamePhase {
  WAITING = 'WAITING',
  STARTING = 'STARTING',
  VOLUNTEER = 'VOLUNTEER',
  WORD_SELECTION = 'WORD_SELECTION',
  DRAWING = 'DRAWING',
  ROUND_RESULT = 'ROUND_RESULT',
  NEXT_ROUND = 'NEXT_ROUND',
  GAME_FINISHED = 'GAME_FINISHED',
  PAUSED = 'PAUSED',
  ABORTED = 'ABORTED',
  CLOSED = 'CLOSED',
}

/** 处于这些阶段时，房间视为“游戏中”。 */
export const ACTIVE_GAME_PHASES: ReadonlySet<GamePhase> = new Set([
  GamePhase.STARTING,
  GamePhase.VOLUNTEER,
  GamePhase.WORD_SELECTION,
  GamePhase.DRAWING,
  GamePhase.ROUND_RESULT,
  GamePhase.NEXT_ROUND,
  GamePhase.PAUSED,
]);
