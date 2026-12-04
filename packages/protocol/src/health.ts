/**
 * 健康检查响应类型（HTTP /api/health）。
 */
export interface HealthResponse {
  status: 'ok' | 'degraded';
  serverTime: number;
  uptimeSeconds: number;
  version: string;
  db: 'ok' | 'down';
  protocolVersion: number;
}
