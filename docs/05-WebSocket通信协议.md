# 05 WebSocket 通信协议

协议统一实现于 `@drawing-party/protocol`，前后端共同引用，避免各自维护。

## 消息信封

```ts
interface GameMessage<T = unknown> {
  type: string;
  requestId?: string;
  timestamp?: number;
  payload: T;
}

interface ServerResponse<T = unknown> {
  type: string;
  requestId?: string;
  code: number;
  message: string;
  data?: T;
  serverTime: number;
}
```

`serverTime` 为游戏倒计时与事件排序的权威依据。

## 消息分类

| 前缀 | 功能 |
|---|---|
| room.* | 房间操作 |
| player.* | 玩家操作 |
| game.* | 游戏流程 |
| draw.* | 绘画同步 |
| answer.* | 猜词 |
| score.* | 积分 |
| system.* | 系统通知 |

## 主要消息（P0 已定义常量）

- 房间：`room.create / room.join / room.leave / room.info / room.player_joined / room.player_left / room.settings_update / room.settings_changed / room.host_changed`
- 玩家：`player.ready / player.unready / player.status / player.reconnect / player.kicked`
- 游戏：`game.start / game.started / game.phase_changed / game.round_started / game.timer / game.round_finished / game.finished / game.abort / game.paused / game.resumed`
- 报名：`game.volunteer / game.volunteer_cancel / game.volunteer_list / game.artist_selected`
- 选词：`game.word_options`（仅画师）/ `game.word_select`（画师）/ `game.word_selected`
- 绘画：`draw.start / draw.points / draw.end / draw.broadcast / draw.undo / draw.clear / draw.snapshot`
- 猜词：`answer.submit / answer.correct / answer.wrong / answer.player_guessed / answer.hint`
- 积分：`score.updated / score.round_result / score.ranking / score.final_result`

## 绘画数据结构

```ts
interface DrawPoint { x: number; y: number; pressure?: number }
interface DrawStroke { strokeId: string; color: string; width: number; tool: 'pen' | 'eraser'; points: DrawPoint[] }
```

坐标为 **0~1 标准化坐标**，兼容不同分辨率；绘画按 30~50ms 分批发送并限制单条消息大小。

## 传输方式

- 基于 Colyseus Room：状态通过 `@colyseus/schema` 同步（`GameState` / `PlayerState`）。
- 高频绘画采用独立消息，不入库；快照与增量需顺序一致。

## P1 实际实现说明（用户与房间系统）

### 房间标识与查询

- 房间号 `GameState.code` 由**服务端**生成 6 位数字，客户端不可指定，避免撞号与伪造。
- 房间列表通过 HTTP `GET /api/rooms` 获取，数据来自 Colyseus `matchMaker.query`，
  返回 `{ rooms: RoomSummary[], totalPlayers: number }`。
- 房间公开元数据仅有 `code / hasPassword / phase`，写入 `RoomListingData.metadata`；
  **密码哈希、答案等敏感数据绝不进入 metadata 或同步状态**。

### 加入与鉴权

Colyseus 的 `joinById(roomId, options)` 携带：

```ts
interface JoinRoomPayload {
  nickname: string;
  code?: string;
  roomId?: string;
  password?: string;
}
```

`Room.onAuth()` 负责校验：

| 校验 | 失败错误码 |
|---|---|
| 昵称为空或超过 20 字符 | 1001 `INVALID_PAYLOAD` |
| 有密码房间但未提供密码 | 2003 `ROOM_PASSWORD_REQUIRED` |
| 密码不匹配 | 2004 `ROOM_PASSWORD_INVALID` |

密码使用 `scrypt` + 16 字节随机盐哈希后仅保存在 Room 实例内存中，格式 `scrypt$<salt>$<hash>`；
校验用 `timingSafeEqual` 做恒定时间比较。首位加入者无需密码（创建者本人）。

### 房间同步状态字段

```ts
class GameState {
  code: string;            // 6 位房间号
  phase: string;           // GamePhase
  serverVersion: number;   // 每次变更自增，便于前端检测漂移
  roundNumber: number;
  hostId: string;
  hasPassword: boolean;    // 仅暴露是否设密
  settings: RoomSettings;  // 轮数、各阶段时长、人数上下限
  players: MapSchema<PlayerState>;
}

class PlayerState {
  id: string;
  nickname: string;
  online: boolean;   // 断线重连宽限期内为 false
  isHost: boolean;
  ready: boolean;
  score: number;
}
```

### P1 消息一览

| 方向 | 消息 | 说明 |
|---|---|---|
| C→S | `room.info` | 请求完整房间信息 |
| S→C | `room.info` | 完整房间信息（含 settings 与玩家列表） |
| S→C | `room.player_joined` | 玩家加入广播 |
| S→C | `room.player_left` | 玩家离开广播 |
| C→S | `room.leave` | 主动离开（服务端以 4000 码关闭） |
| C→S | `room.settings_update` | 房主修改配置（仅 WAITING 阶段） |
| S→C | `room.settings_changed` | 配置变更广播 / 错误响应 |
| S→C | `room.host_changed` | 房主转移广播 |
| C→S | `player.ready` / `player.unready` | 准备 / 取消准备 |
| S→C | `player.status` | 准备状态变更广播 |
| C→S | `game.start` | 房主开始游戏 |
| S→C | `game.started` | 开始成功广播 / 失败错误响应 |

### 错误响应约定

所有失败响应通过 `buildErrorResponse` 统一信封，`code` 取自 `ErrorCode`，
`message` 为中文可读文案。**错误只回给发起请求的客户端**，不广播，避免刷屏。

### 断线重连

`onLeave(client, consented)` 中：

- `consented === false`（网络异常）：玩家 `online` 置 false，`allowReconnection(client, 60)` 保留 60 秒；
  重连成功则恢复 `online`，超时后正式移除并转移房主。
- `consented === true`（主动离开）：立即移除。

### 开始游戏校验顺序

`checkCanStart()`（`rooms/room-rules.ts`，纯函数、有单测）按序校验：

1. `phase === WAITING`，否则 3003 `INVALID_PHASE`
2. 在线人数 ≥ `settings.minPlayers`，否则 3002 `NOT_ENOUGH_PLAYERS`
3. 所有在线玩家 `ready === true`，否则 3006 `NOT_ALL_READY`

房主默认视为已准备，且在等待阶段始终 `ready === true`。

## P2 实际实现说明（游戏状态机）

### 新增同步状态字段

```ts
class GameState {
  roundNumber: number;      // 当前轮次（0 表示未开始）
  totalRounds: number;      // 整局总轮数，开始时从 settings 快照
  artistId: string;         // 当前画师；空串表示未选出
  volunteers: string[];     // 本轮报名者 sessionId 列表
  phaseEndsAt: number;      // 阶段结束的服务端时间戳，0 表示无倒计时
  phaseDurationMs: number;  // 阶段总时长，供前端画进度条
  wordLength: number;       // 当前词字数（用于生成占位符）
  guessedCount: number;     // 本轮已猜中人数
}

class PlayerState {
  hasDrawn: boolean;        // 本局是否已担任过画师（轮换用）
  guessedThisRound: boolean;// 本轮是否已猜中（防重复计分）
  guessRank: number;        // 本轮猜中名次，0 表示未猜中
}
```

### P2 消息一览

| 方向 | 消息 | 目标 | 说明 |
|---|---|---|---|
| C→S | `game.volunteer` | — | 报名成为画师 |
| C→S | `game.volunteer_cancel` | — | 取消报名 |
| S→C | `game.volunteer_list` | 全体 | 报名列表 + `endsAt` |
| S→C | `game.phase_changed` | 全体 | 阶段、轮次、`phaseEndsAt`、`phaseDurationMs` |
| S→C | `game.started` | 全体 | 开始成功；失败时错误只回房主 |
| S→C | `game.artist_selected` | 全体 | `artistId` / `artistNickname` / `roundNumber` |
| S→C | `game.word_options` | **仅画师** | 3 个候选词 + `endsAt` |
| C→S | `game.word_select` | — | 画师提交所选词 |
| S→C | `game.word_selected` | 全体 | `wordMask` + `wordLength`（**不含答案**） |
| C→S | `answer.submit` | — | 提交猜词 |
| S→C | `answer.correct` | **仅猜中者** | `rank` / `gained` / `totalScore` / `word` |
| S→C | `answer.wrong` | **仅提交者** | 猜错回执，不含答案 |
| S→C | `answer.player_guessed` | 全体 | 有人猜中：`nickname` / `rank` / `guessedCount` |
| S→C | `score.round_result` | 全体 | `word` / `entries` / `artistScore` / `reason` |
| S→C | `score.final_result` | 全体 | `ranking[]` 按分数降序 |

### 阶段枚举与轮次结束原因

- 阶段：`STARTING / VOLUNTEER / WORD_SELECTION / DRAWING / ROUND_RESULT / NEXT_ROUND /
  GAME_FINISHED`（异常态 `ABORTED`）。
- `score.round_result.reason`：`NORMAL`（时间到）/ `ALL_GUESSED`（全员猜中）/
  `ARTIST_LEFT`（画师离开）。

### 为什么候选词与答案不走同步状态

Colyseus 的 `@colyseus/schema` 状态会全量同步给房间内**所有**客户端，
任何写进 `GameState` 的字段都不可能只让部分人看到。因此：

- 候选词用 `sendTo(artistId, ...)` 定向发送。
- 正确答案只存于 `GameManager` 私有字段，直到 `score.round_result` 才公开。
- 状态里只保留 `wordLength`，前端据此渲染 `＿＿＿` 占位符。

### 倒计时的权威来源

`phaseEndsAt` 是**服务端时间戳**，前端用本地时间与之比较得到剩余秒数。
避免逐秒广播 `game.timer` 造成的消息量，同时服务端的定时器仍是唯一触发者：
即使前端时钟偏差，阶段推进也不会由客户端触发。
