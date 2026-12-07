/**
 * 纯规则函数（无 IO），便于单元测试与后续被 GameManager 复用。
 */
import { ErrorCode } from '@drawing-party/constants';

export interface RoomRulePlayer {
  id: string;
  online: boolean;
  isHost: boolean;
  ready: boolean;
}

export interface StartCheckInput {
  phase: string;
  players: readonly RoomRulePlayer[];
  minPlayers: number;
}

export type StartCheckResult = { ok: true } | { ok: false; code: ErrorCode; message: string };

/** 校验当前是否允许开始游戏：阶段、人数、准备状态。 */
export function checkCanStart(input: StartCheckInput): StartCheckResult {
  if (input.phase !== 'WAITING') {
    return { ok: false, code: ErrorCode.INVALID_PHASE, message: '当前阶段不允许开始游戏' };
  }
  const onlinePlayers = input.players.filter((player) => player.online);
  if (onlinePlayers.length < input.minPlayers) {
    return {
      ok: false,
      code: ErrorCode.NOT_ENOUGH_PLAYERS,
      message: `至少需要 ${input.minPlayers} 名在线玩家`,
    };
  }
  const notReady = onlinePlayers.filter((player) => !player.ready);
  if (notReady.length > 0) {
    return {
      ok: false,
      code: ErrorCode.NOT_ALL_READY,
      message: `还有 ${notReady.length} 名玩家未准备`,
    };
  }
  return { ok: true };
}

/**
 * 选择新房主：优先在线玩家，其次按传入顺序取第一位。
 * @param players 当前剩余玩家（已移除离开者）
 * @param leavingId 离开的玩家 id
 */
export function pickNextHost(
  players: readonly RoomRulePlayer[],
  leavingId: string,
): RoomRulePlayer | null {
  const candidates = players.filter((player) => player.id !== leavingId);
  if (candidates.length === 0) {
    return null;
  }
  return candidates.find((player) => player.online) ?? candidates[0] ?? null;
}

/**
 * 找出与给定昵称同名的**离线**玩家 id。
 *
 * 用途：玩家刷新页面或换标签页重进时，旧连接会在重连宽限期（60 秒）内以
 * `online = false` 留在房间里；若不去重，同一个昵称就会出现两次。
 * 只清理离线者，不会误伤在线的同名玩家。
 */
export function findOfflineDuplicates(
  players: readonly RoomRulePlayer[],
  nicknameOf: (playerId: string) => string,
  nickname: string,
): string[] {
  return players
    .filter((player) => !player.online && nicknameOf(player.id) === nickname)
    .map((player) => player.id);
}
