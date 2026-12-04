/**
 * 把 Colyseus Room 的 clock 适配为 GameClock。
 * Room.clock 由 Colyseus 管理，房间销毁时会自动清理，无需手动释放。
 */
import type { ClockTimerLike } from './clock-types';
import type { GameClock } from './GameManager';

export function createColyseusClock(clock: ClockTimerLike): GameClock {
  return {
    now: () => Date.now(),
    schedule: (delayMs, callback) => {
      const delayed = clock.setTimeout(() => {
        callback();
      }, delayMs);
      return () => {
        delayed.clear();
      };
    },
  };
}
