/**
 * HTTP 服务：封装对后端 /api 的请求。基础地址可由 VITE_API_BASE 覆盖，默认走 Vite 代理。
 */
import type { HealthResponse } from '@drawing-party/protocol';
import type { RoomListResult } from '@drawing-party/protocol';

const rawBase = import.meta.env.VITE_API_BASE?.trim() ?? '';
const API_BASE = rawBase.replace(/\/$/, '');

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  if (!response.ok) {
    throw new Error(`请求失败: ${response.status} ${response.statusText}`);
  }
  return (await response.json()) as T;
}

export function fetchHealth(): Promise<HealthResponse> {
  return request<HealthResponse>('/api/health');
}

export function fetchRooms(): Promise<RoomListResult> {
  return request<RoomListResult>('/api/rooms');
}
