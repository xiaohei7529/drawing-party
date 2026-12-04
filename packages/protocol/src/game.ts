/**
 * 游戏流程相关消息 payload（P2：状态机）。
 */

/** 阶段变更广播 */
export interface GamePhaseChangedPayload {
  phase: string;
  roundNumber: number;
  totalRounds: number;
  /** 阶段结束的服务端时间戳（0 表示该阶段无倒计时） */
  phaseEndsAt: number;
  phaseDurationMs: number;
}

/** 画师报名列表 */
export interface VolunteerListPayload {
  volunteers: string[];
  endsAt: number;
}

/** 画师选出通知 */
export interface ArtistSelectedPayload {
  artistId: string;
  artistNickname: string;
  roundNumber: number;
}

/** 候选词（仅发送给画师） */
export interface WordOptionsPayload {
  options: string[];
  endsAt: number;
}

/** 画师选定词语后的公开信息（不含答案） */
export interface WordSelectedPayload {
  artistId: string;
  wordMask: string;
  wordLength: number;
}

/** 玩家猜中（广播，不含答案） */
export interface PlayerGuessedPayload {
  playerId: string;
  nickname: string;
  rank: number;
  guessedCount: number;
  totalGuessers: number;
}

/** 猜中回执（仅发送给猜中者） */
export interface AnswerCorrectPayload {
  rank: number;
  gained: number;
  totalScore: number;
  word: string;
}

/** 本轮得分条目 */
export interface RoundScoreEntryPayload {
  playerId: string;
  nickname: string;
  rank: number;
  gained: number;
  totalScore: number;
}

/** 本轮结算 */
export interface RoundResultPayload {
  roundNumber: number;
  word: string;
  artistId: string;
  artistNickname: string;
  artistScore: number;
  entries: RoundScoreEntryPayload[];
  /** 结束原因：NORMAL / ALL_GUESSED / TIMEOUT / ARTIST_LEFT */
  reason: string;
}

/** 最终排名条目 */
export interface FinalRankingEntry {
  playerId: string;
  nickname: string;
  score: number;
  rank: number;
}

/** 最终排名 */
export interface FinalResultPayload {
  ranking: FinalRankingEntry[];
}
