/**
 * Colyseus Clock 的最小结构约束（避免直接依赖内部类型）。
 */

export interface DelayedLike {
  clear(): void;
}

export interface ClockTimerLike {
  setTimeout(callback: () => void, delayMs: number): DelayedLike;
}
