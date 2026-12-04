/**
 * 画师选择算法（纯函数，可单测）。
 * 规则见 docs/03-核心玩法设计.md「画师选择算法」。
 */

export interface ArtistCandidate {
  id: string;
  online: boolean;
  hasDrawn: boolean;
}

export interface ArtistSelectionInput {
  candidates: readonly ArtistCandidate[];
  volunteerIds: readonly string[];
  /** 注入随机源，便于测试确定性 */
  random?: () => number;
}

/**
 * 选出本轮画师。
 *
 * 优先级：
 * 1. 已报名 且 在线 且 本局未担任过
 * 2. 在线 且 本局未担任过（无人报名时的兜底）
 * 3. 已报名 且 在线（所有人都当过了，重置轮换）
 * 4. 任意在线玩家（最终兜底）
 *
 * @returns 选中的玩家 id；无任何在线玩家时返回 null
 */
export function selectArtist(input: ArtistSelectionInput): string | null {
  const random = input.random ?? Math.random;
  const volunteerSet = new Set(input.volunteerIds);
  const onlineCandidates = input.candidates.filter((candidate) => candidate.online);

  if (onlineCandidates.length === 0) {
    return null;
  }

  const tiers: ArtistCandidate[][] = [
    onlineCandidates.filter((c) => volunteerSet.has(c.id) && !c.hasDrawn),
    onlineCandidates.filter((c) => !c.hasDrawn),
    onlineCandidates.filter((c) => volunteerSet.has(c.id)),
    onlineCandidates,
  ];

  const pool = tiers.find((tier) => tier.length > 0);
  if (!pool) {
    return null;
  }

  const index = Math.min(Math.floor(random() * pool.length), pool.length - 1);
  return pool[index]?.id ?? null;
}
