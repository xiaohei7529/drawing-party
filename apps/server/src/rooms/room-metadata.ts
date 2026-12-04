/**
 * 房间元数据：写入 Colyseus RoomListingData.metadata，供大厅列表查询。
 * 仅存放公开信息，禁止写入正确答案等敏感数据。
 */
export interface RoomMetadata {
  code: string;
  hasPassword: boolean;
  phase: string;
}

export function isRoomMetadata(value: unknown): value is RoomMetadata {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.code === 'string' &&
    typeof candidate.hasPassword === 'boolean' &&
    typeof candidate.phase === 'string'
  );
}
