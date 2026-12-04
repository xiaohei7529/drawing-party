/**
 * 玩家状态（同步给前端的可见字段）。
 */
import { Schema, type } from '@colyseus/schema';

export class PlayerState extends Schema {
  @type('string') id: string = '';
  @type('string') nickname: string = '';
  @type('boolean') online: boolean = true;
  @type('boolean') isHost: boolean = false;
  @type('boolean') ready: boolean = false;
  @type('number') score: number = 0;

  /** 本局是否担任过画师（用于轮换） */
  @type('boolean') hasDrawn: boolean = false;
  /** 本轮是否已猜中 */
  @type('boolean') guessedThisRound: boolean = false;
  /** 本轮猜中名次（0 表示未猜中） */
  @type('number') guessRank: number = 0;
}
