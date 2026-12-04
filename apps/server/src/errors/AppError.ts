/**
 * 业务异常：携带统一错误码，供 Room 层转换为标准响应。
 */
import { ERROR_MESSAGES, ErrorCode } from '@drawing-party/constants';

export class AppError extends Error {
  public readonly code: ErrorCode;

  constructor(code: ErrorCode, message?: string) {
    super(message ?? ERROR_MESSAGES[code]);
    this.name = 'AppError';
    this.code = code;
  }
}
