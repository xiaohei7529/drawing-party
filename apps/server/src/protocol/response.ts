/**
 * 服务端响应构造：统一封装 ServerResponse 信封。
 */
import { ERROR_MESSAGES, ErrorCode } from '@drawing-party/constants';
import type { ServerResponse } from '@drawing-party/protocol';

export function buildResponse<T>(
  type: string,
  payload: {
    data?: T;
    code?: ErrorCode;
    message?: string;
    requestId?: string;
  } = {},
): ServerResponse<T> {
  const code = payload.code ?? ErrorCode.OK;
  return {
    type,
    requestId: payload.requestId,
    code,
    message: payload.message ?? ERROR_MESSAGES[code],
    data: payload.data,
    serverTime: Date.now(),
  };
}

export function buildErrorResponse<T = never>(
  type: string,
  code: ErrorCode,
  message?: string,
  requestId?: string,
): ServerResponse<T> {
  return buildResponse<T>(type, { code, message, requestId });
}
