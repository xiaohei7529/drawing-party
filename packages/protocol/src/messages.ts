/**
 * 统一消息信封，取自后续开发任务书第三部分 3.1。
 */

/** 客户端 -> 服务端 请求/命令 */
export interface GameMessage<T = unknown> {
  type: string;
  requestId?: string;
  timestamp?: number;
  payload: T;
}

/** 服务端 -> 客户端 统一响应 */
export interface ServerResponse<T = unknown> {
  type: string;
  requestId?: string;
  code: number;
  message: string;
  data?: T;
  serverTime: number;
}

/** 协议版本号（随不兼容变更递增） */
export const PROTOCOL_VERSION = 1;
