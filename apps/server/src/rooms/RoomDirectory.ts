/**
 * 房间目录：基于 Colyseus matchMaker 查询房间列表与在线人数。
 * 供 HTTP 大厅接口使用，避免在 Room 内做跨房间聚合。
 */
import colyseus from 'colyseus';
import { GamePhase } from '@drawing-party/constants';
import type { RoomListResult, RoomSummary } from '@drawing-party/protocol';
import type { RoomMetadata } from './room-metadata';

const { matchMaker } = colyseus;

interface RoomListingLike {
  roomId: string;
  clients: number;
  maxClients: number;
  metadata?: unknown;
}

function toSummary(listing: RoomListingLike): RoomSummary {
  const metadata = (listing.metadata ?? {}) as Partial<RoomMetadata>;
  return {
    roomId: listing.roomId,
    code: metadata.code ?? listing.roomId.slice(0, 6),
    playerCount: listing.clients,
    maxPlayers: listing.maxClients,
    phase: metadata.phase ?? GamePhase.WAITING,
    hasPassword: metadata.hasPassword ?? false,
  };
}

/** 查询所有对局尚未结束的房间，按人数降序。 */
export async function listRooms(): Promise<RoomListResult> {
  const listings = (await matchMaker.query({ name: 'game' })) as RoomListingLike[];

  const rooms = listings
    .map(toSummary)
    .filter((room) => room.phase !== GamePhase.GAME_FINISHED && room.phase !== GamePhase.CLOSED)
    .sort((left, right) => right.playerCount - left.playerCount);

  return {
    rooms,
    totalPlayers: rooms.reduce((sum, room) => sum + room.playerCount, 0),
  };
}
