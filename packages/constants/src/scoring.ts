/**
 * 积分规则常量，取自正式产品需求文档 4.6。
 */

/** 按猜中顺序（1 起）对应的积分；超出数组长度使用 FALLBACK_GUESS_SCORE。 */
export const GUESS_SCORE_BY_RANK: readonly number[] = Object.freeze([100, 80, 60]);

/** 第四名及以后的猜中积分 */
export const FALLBACK_GUESS_SCORE = 40;

/** 每有一名玩家猜中，画师获得的积分 */
export const ARTIST_SCORE_PER_GUESS = 20;

/** 根据猜中名次（从 1 开始）计算猜词者得分。 */
export function calcGuesserScore(rank: number): number {
  if (!Number.isInteger(rank) || rank < 1) {
    return 0;
  }
  return GUESS_SCORE_BY_RANK[rank - 1] ?? FALLBACK_GUESS_SCORE;
}
