/**
 * 绘画数据结构，取自后续开发任务书第三部分 3.8。坐标为 0~1 标准化坐标。
 */
export interface DrawPoint {
  x: number;
  y: number;
  pressure?: number;
}

export type DrawTool = 'pen' | 'eraser';

export interface DrawStroke {
  strokeId: string;
  color: string;
  width: number;
  tool: DrawTool;
  points: DrawPoint[];
}

/** 单笔增量：开始 */
export interface DrawStartPayload {
  strokeId: string;
  color: string;
  width: number;
  tool: DrawTool;
  seq: number;
}

/** 单笔增量：追加坐标点 */
export interface DrawPointsPayload {
  strokeId: string;
  points: DrawPoint[];
  seq: number;
}

/** 单笔增量：结束 */
export interface DrawEndPayload {
  strokeId: string;
  seq: number;
}
