/**
 * 房间配置校验与合并工具（与前端共享取值范围）。
 */
import {
  DEFAULT_ROOM_SETTINGS,
  ROOM_SETTINGS_LIMITS,
  type RoomSettings,
} from '@drawing-party/constants';
import type { UpdateSettingsPayload } from '@drawing-party/protocol';
import { ErrorCode } from '@drawing-party/constants';
import { AppError } from '../errors/AppError';

type NumericSettingKey = keyof typeof ROOM_SETTINGS_LIMITS;

const NUMERIC_KEYS: readonly NumericSettingKey[] = [
  'totalRounds',
  'volunteerDurationMs',
  'wordSelectionDurationMs',
  'drawingDurationMs',
  'roundResultDurationMs',
];

function assertInRange(key: NumericSettingKey, value: number): void {
  const { min, max } = ROOM_SETTINGS_LIMITS[key];
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new AppError(
      ErrorCode.INVALID_PAYLOAD,
      `配置 ${key} 需为 ${min}~${max} 的整数`,
    );
  }
}

/**
 * 将部分更新合并到基础配置上，并校验取值范围。
 * @throws AppError 当任一字段非法时。
 */
export function mergeRoomSettings(
  base: RoomSettings,
  patch: UpdateSettingsPayload = {},
): RoomSettings {
  const merged: RoomSettings = { ...base };

  for (const key of NUMERIC_KEYS) {
    const nextValue = patch[key];
    if (nextValue === undefined) {
      continue;
    }
    assertInRange(key, nextValue);
    merged[key] = nextValue;
  }

  return merged;
}

export function createDefaultRoomSettings(): RoomSettings {
  return { ...DEFAULT_ROOM_SETTINGS };
}
