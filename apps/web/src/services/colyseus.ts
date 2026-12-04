/**
 * Colyseus 客户端封装：单例客户端 + 房间操作方法。
 */
import { Client, type Room } from 'colyseus.js';
import type { CreateRoomPayload, JoinRoomPayload } from '@drawing-party/protocol';

function resolveColyseusEndpoint(): string {
  const configured = import.meta.env.VITE_COLYSEUS_URL?.trim();
  if (configured) {
    return configured;
  }
  const protocol = window.location.protocol === 'https:' ? 'https' : 'http';
  return `${protocol}://${window.location.hostname}:2567`;
}

let sharedClient: Client | null = null;

/** 复用单个客户端实例，避免重复建立底层连接配置。 */
export function createColyseusClient(): Client {
  if (!sharedClient) {
    sharedClient = new Client(resolveColyseusEndpoint());
  }
  return sharedClient;
}

/** 创建或加入一个测试房间，用于 P0 连通性验证。 */
export function joinTestRoom(nickname: string): Promise<Room> {
  const client = createColyseusClient();
  return client.joinOrCreate('game', { nickname });
}

/** 创建新房间。 */
export function createRoom(payload: CreateRoomPayload): Promise<Room> {
  return createColyseusClient().create('game', payload);
}

/** 按房间 id 加入的参数（roomId 必填）。 */
export interface JoinRoomByIdOptions extends JoinRoomPayload {
  roomId: string;
}

/** 按房间 id 加入。 */
export function joinRoomById(payload: JoinRoomByIdOptions): Promise<Room> {
  return createColyseusClient().joinById(payload.roomId, payload);
}

/** 断线重连。 */
export function reconnectRoom(reconnectionToken: string): Promise<Room> {
  return createColyseusClient().reconnect(reconnectionToken);
}
