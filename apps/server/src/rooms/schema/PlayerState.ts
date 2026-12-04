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
}
