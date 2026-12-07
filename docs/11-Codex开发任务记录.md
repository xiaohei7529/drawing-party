# 11 开发任务记录

## 阶段总览

| 阶段 | 任务 | 交付 |
|---|---|---|
| P0 | 项目初始化与架构搭建 | 可运行前后端工程（本次） |
| P1 | 用户与房间系统 | 多人进入同一房间 |
| P2 | 游戏状态机 | 完整游戏流程 |
| P3 | Canvas 绘画系统 | PC/手机实时绘画 |
| P4 | 猜词与积分系统 | 完整游戏闭环 |
| P5 | 断线重连与异常处理 | 稳定联机体验 |
| P6 | UI、排行榜及体验优化 | 完整产品界面 |
| P7 | 压力测试和内网部署 | 可交付版本 |

## P0 实施记录（2026-12）

### 完成内容

- Monorepo 骨架：`apps/web`、`apps/server`、`packages/{constants,protocol,shared}`、`database`、`deploy`、`docs`、`scripts`。
- 根工具链：pnpm workspace、TypeScript（strict + noUncheckedIndexedAccess）、ESLint 9 flat config、Prettier、EditorConfig。
- 共享包：`GamePhase` 枚举、默认房间配置、积分常量、错误码；统一消息信封与消息类型常量；`normalizeAnswer` + 单测；三个包 `tsup` 构建（ESM+CJS+d.ts）。
- 后端：Express `/api/health`（含 DB 状态）、zod 配置校验、pino 日志、Prisma 单例、Colyseus `GameRoom` + `GameState`/`PlayerState`、Vitest + supertest 测试。
- 前端：Vite + Router + Pinia，5 个响应式占位页面（首页/大厅/房间/游戏/结算），HTTP 健康检查与 colyseus 客户端封装。
- 数据库：Prisma schema（Player/Room/Word）、首个迁移已应用、种子脚本（5 词 + 1 房间）。
- 部署：Dockerfile.server / Dockerfile.web / nginx.conf / docker-compose.yml。

### 关键决策与偏差

- **版本锁定**：npm registry 暴露的 latest 为前沿版本（Vite 8/Prisma 8 rc/TS 7），遵循「稳定兼容」原则锁定：Vue 3.5、Vite 5.4、Pinia 2.2、Vue Router 4.4、Colyseus 0.15、Prisma 5.22、Express 4、TS 5.6、Vitest 2.1。
- **Colyseus 导入**：0.15 的 `colyseus` 以 CJS 发布，Node ESM 无法解析具名导出，改用 `import colyseus from 'colyseus'` 后解构 `Server`/`Room`。
- **迁移目录**：Prisma 迁移生成于 `apps/server/prisma/migrations`（Prisma 标准约定），`database/` 存放种子脚本。
- **环境**：本地以 Laragon MySQL 5.7 验证；Docker 守护不可用，仅 `docker compose config` 校验。

### 已知问题 / 限制

- MySQL 5.7 已 EOL，建议后续升级至 8.0。
- Room 暂含最小逻辑，游戏业务将在 P2 抽离到 `GameManager`。
- Colyseus 运行时提示 `server`/`verifyClient` 选项将在未来版本迁移到 `WebSocketTransport`（当前 0.15 仍可用，暂不处理）。

### P1 建议

1. 房间系统：创建/加入/离开、房间号、密码校验、房主转移、房间列表与在线人数。
2. 抽取 `GameManager` 与房间配置数据结构。
3. 前端接入真实 colyseus 房间状态，替换占位数据。
4. 为房间服务补充集成测试（含多人并发加入）。

---

## P1 实施记录（2026-12）

### 范围

用户与房间系统，不含完整玩法（报名/选词/绘画/猜词留待 P2+）。

### 完成内容

**服务端**

| 文件 | 说明 |
|---|---|
| `rooms/GameRoom.ts` | 重写：`onAuth` 昵称与密码校验、`onJoin/onLeave` 生命周期、`room.info/player.ready/settings_update/game.start/room.leave` 处理器、房主自动转移、60 秒断线重连宽限 |
| `rooms/room-rules.ts` | 纯规则函数 `checkCanStart` / `pickNextHost`，被 Room 与测试共用 |
| `rooms/room-settings.ts` | `mergeRoomSettings` 按 `ROOM_SETTINGS_LIMITS` 校验合并、`createDefaultRoomSettings` 返回副本 |
| `rooms/room-serializer.ts` | 状态 → DTO（`PlayerSummary` / `RoomSettingsPayload` / `RoomInfoResult`） |
| `rooms/room-metadata.ts` | `RoomMetadata`（code/hasPassword/phase）+ 类型守卫 |
| `rooms/RoomDirectory.ts` | 基于 `matchMaker.query` 的房间列表聚合 |
| `rooms/schema/RoomSettingsSchema.ts` | 房间配置同步结构 |
| `rooms/schema/{GameState,PlayerState}.ts` | 新增 `code`/`hasPassword`/`settings`；`PlayerState` 新增 `ready` |
| `security/password.ts` | scrypt + 随机盐哈希与恒定时间校验 |
| `errors/AppError.ts` | 带 `ErrorCode` 的业务异常 |
| `protocol/response.ts` | `buildResponse` / `buildErrorResponse` 统一信封 |
| `routes/rooms.ts` | `GET /api/rooms` 大厅列表 |
| `app.ts` | 可选注入 `listRooms`（未注入则不注册路由，便于测试隔离） |
| `index.ts` | 装配路由与房间定义 |

**共享层**

- `packages/constants`：新增 `NOT_ALL_READY(3006)`、`ROOM_SETTINGS_LIMITS`。
- `packages/protocol`：新增 `room.ts`（`CreateRoomPayload` / `JoinRoomPayload` / `RoomSummary` / `RoomListResult` / `PlayerSummary` / `RoomInfoResult` / `RoomSettingsPayload` / `UpdateSettingsPayload` / `HostChangedPayload` / `GameStartedPayload`）。
- `packages/shared`：新增 `generateUniqueRoomCode`（去重生成）。

**前端**

| 文件 | 说明 |
|---|---|
| `stores/room.ts` | 重写：持有 Colyseus 连接，`onStateChange` 驱动只读视图；`isHost/selfPlayer/allReady/canStart` 计算属性；`setReady/startGame/updateSettings/leaveRoom` |
| `services/colyseus.ts` | 单例 Client；`createRoom` / `joinRoomById` / `reconnectRoom` |
| `services/http.ts` | 新增 `fetchRooms()` |
| `views/HomeView.vue` | 创建房间时可选设置密码、真实创建并跳转、错误提示 |
| `views/LobbyView.vue` | 真实房间列表（5 秒轮询）、在线总人数、阶段标签、有密码标记、按房间号定位加入 |
| `views/RoomView.vue` | 真实玩家列表、准备/取消准备、房主改轮数、开始按钮按规则禁用、密码弹层、离线标记、开始后跳转游戏页 |

**测试**

| 文件 | 用例数 |
|---|---|
| `security/password.test.ts` | 5 |
| `rooms/room-settings.test.ts` | 6 |
| `rooms/room-rules.test.ts` | 8 |
| `routes/rooms.test.ts` | 3 |

服务端测试合计 31 个（含 P0 的 9 个），`packages/shared` 12 个。

**端到端验证**（`apps/web/scripts/verify-rooms.mjs`，12 项全通过）

1. 创建房间并生成 6 位房间号
2. 首名玩家自动成为房主
3. 第二名玩家加入且双方状态同步为 2 人
4. 未全部准备时开始被拒绝（3006）
5. 准备状态同步
6. 房主开始后阶段推进到 `STARTING`
7. 房主离开后自动转移房主
8. 创建带密码房间
9. 缺密码加入被拒绝（2003）
10. 错误密码加入被拒绝（2004）
11. 正确密码加入成功
12. `GET /api/rooms` 返回包含该房间的列表

### 关键决策

- **房间号服务端生成**：客户端传入的 `code` 一律忽略，避免撞号与伪造。
- **密码只在内存**：`passwordHash` 是 Room 实例私有字段，不进 `GameState`、不进 metadata；`hasPassword` 仅作展示。
- **纯函数承载规则**：`checkCanStart` / `pickNextHost` / `mergeRoomSettings` 均可单测，Room 只做状态读写与广播，为 P2 抽离 `GameManager` 铺路。
- **错误不广播**：失败响应只发给发起者，避免 20 人房间刷屏。
- **路由可注入**：`createApp({ listRooms })` 不注入则不注册 `/api/rooms`，使 HTTP 测试不依赖 matchMaker。
- **globals 依赖**：ESLint 9 需要显式声明浏览器/Node 全局，新增根 devDependency `globals`。

### 已知问题 / 限制

- 房间列表存在最多 5 秒延迟（前端轮询）；后续可用 Colyseus `subscribeLobby` 或 SSE 推送优化。
- 房间仅存于内存，进程重启即丢失；持久化房间需 Redis driver + presence（P7 内网部署时评估）。
- `room.join`（按房间号加入）仍由前端先查列表再 `joinById`；后续可加 `filterBy(['code'])` 支持服务端按房间号匹配。
- 前端进入房间页依赖 `playerStore.nickname`；刷新页面后昵称暂未持久化（localStorage 留待 P5）。
- 开始游戏后仅推进到 `STARTING` 并跳转游戏页，游戏页仍为 P0 占位，等待 P2。

---

## P2 实施记录（2026-12）

### 范围

完整游戏状态机：画师报名与选择、三选一选词、猜词判定与积分、轮次结算、最终排名、异常兜底。
不含 Canvas 绘画同步（P3）与绘画阶段的断线暂停恢复（P5）。

### 完成内容

**共享层**

| 文件 | 变更 |
|---|---|
| `constants/room-config.ts` | 新增 `STARTING_DURATION_MS`、`NEXT_ROUND_DURATION_MS`、`ROOM_SETTINGS_LIMITS` |
| `constants/error-codes.ts` | 新增 `NOT_ALL_READY(3006)` |
| `protocol/game.ts` | 新建：游戏流程 payload 类型（阶段、报名、选词、猜词、结算、排名） |

**服务端**

| 文件 | 说明 |
|---|---|
| `game/GameManager.ts` | 状态机主体：唯一入口 `transitionTo`、报名/选词/猜词/计分/结算/排名 |
| `game/artist-selection.ts` | 纯函数 `selectArtist`，四级优先队列 + 随机 |
| `game/word-pool.ts` | `FALLBACK_WORDS`、`loadWordPool`（Prisma 失败降级）、`pickWordOptions`（无放回） |
| `game/word-mask.ts` | `buildWordMask` 生成全角下划线占位 |
| `game/colyseus-clock.ts` | `Room.clock` → `GameClock` 适配器 |
| `game/clock-types.ts` | 最小定时器接口，避免测试依赖 Colyseus 类型 |
| `rooms/GameRoom.ts` | 接入 `GameManager`：新增 6 个消息处理器，`createGameHost()` 注入广播/定向发送/时钟，`removePlayer` 先通知管理器 |
| `rooms/schema/GameState.ts` | 新增 `artistId` / `volunteers` / `phaseEndsAt` / `phaseDurationMs` / `wordLength` / `guessedCount` |
| `rooms/schema/PlayerState.ts` | 新增 `hasDrawn` / `guessedThisRound` / `guessRank` |

**前端**

| 文件 | 说明 |
|---|---|
| `stores/room.ts` | 新增 10 个游戏字段与 5 个方法；`answerFeedback` 区分猜中/猜错；500ms ticker 驱动倒计时 |
| `views/GameView.vue` | 整体重写：按阶段渲染报名/选词/结算/排名，顶栏显示真实轮次与画师昵称，侧栏猜词输入 |
| `views/ResultView.vue` | 由占位假数据改为读取 `score.final_result` 真实排名 |

**验证脚本**

| 脚本 | 断言数 | 说明 |
|---|---|---|
| `apps/web/scripts/verify-game.mjs` | 18 | 完整一局：开始→报名→选词→绘画→猜词→结算→排名 |

### 关键决策

- **正确答案绝不进 schema**：`@colyseus/schema` 状态全量同步给所有客户端，
  因此答案只存于 `GameManager` 私有字段，状态里仅有 `wordLength`。
- **单一阶段入口**：所有阶段切换经 `transitionTo()`，先清定时器 → 写状态 → 广播 → 排下一阶段，
  避免旧定时器引发的阶段跳变。
- **四级优先队列**：`selectArtist` 用「已报名且未画过 > 未画过 > 已报名 > 全部在线」，
  配合全员画过则重置，兼顾公平与不卡局。
- **错误只回发起者**：`runGameAction` 统一捕获 `AppError`，避免 20 人房间被错误刷屏。
- **时钟可注入**：`GameClock` 抽象让游戏逻辑用例全部用手写 `FakeClock` 精确推进，
  无需真实等待。
- **结算先于清理**：`handlePlayerLeave` 在 `finishRound` 之后才清 `artistId`，
  否则结算 payload 取不到画师昵称。

### 遇到的问题与修复

1. **e2e 首次运行 `ReferenceError: otherRoom is not defined`**
   —— 脚本在未知画师身份时就引用 `otherRoom`。修复：补 `otherRoom` 定义。
2. **`game.word_options` 等待超时**
   —— 消息在阶段切换瞬间发出，脚本等 `WORD_SELECTION` 状态后才挂监听，消息已丢失。
   修复：新增 `waitMessageOnAny(rooms, type)`，在还不知道画师时于两个房间上同时挂监听，
   顺带把「候选词接收方必须是画师」变成强断言。
3. **`.env` 丢失导致后端启动失败（`DATABASE_URL: Required`）**
   —— 早前 `pnpm install --force` 破坏了 node_modules 与环境文件。
   修复：重建 `apps/server/.env`（已被 `.gitignore` 忽略，不影响仓库）。
4. **画师离开时结算 payload 昵称为空**
   —— 原实现先 `state.artistId = ''` 再 `finishRound`，payload 取不到玩家。
   修复：调整为「先结算、后清空」，并新增单测锁住该行为。
5. **长局画师次序固化**
   —— 所有人都画过后 `hasDrawn` 恒为 true，优先队列退化成固定顺序。
   修复：`resetDrawnCycleIfExhausted()` 在选画师前重置，新增单测验证。
6. **猜错无任何反馈**
   —— 玩家无法区分「猜错」与「消息丢失」。
   修复：新增 `answer.wrong` 定向回执（不含答案），前端 `answerFeedback` 展示。

### 已知问题 / 限制

- Canvas 绘画同步未实现，`draw.*` 消息仍只有常量定义。
- 绘画阶段画师断线直接结算本轮，未做「暂停 + 等待重连」。
- `answer.wrong` 未做频率限制（P5 统一加限流）。
- 前端未展示 `ROUND_RESULT` 的结束原因文案。
- 词库读取失败静默降级，缺少可观测告警。

### P3 建议

1. Canvas 绘画：标准化坐标 `0~1`、`draw.points` 批量（30~50ms）发送、`draw.clear` / `draw.undo`。
2. 笔迹快照：中途加入的玩家通过 `draw.snapshot` 补齐历史笔迹。
3. 仅画师可绘制的服务端校验（`phase === DRAWING && artistId === sessionId`）。
4. 绘画消息大小与频率限制，避免单条消息过大。
5. 前端画布 pointer 事件 + 自适应尺寸（`touch-action: none` 已就位）。

---

## P2 缺陷修复记录（加入房间流程）

### 现象

1. 玩家加入房间后直接跳进游戏页，没有机会准备。
2. 返回大厅再进入，房间里出现同名重复玩家。

### 根因（三处，互相独立）

1. **首个状态补丁未到达就写状态**
   Colyseus 的 `create()` / `joinById()` resolve 时，客户端持有的仍是空 schema，
   `state.phase` 为 `undefined`（已用诊断脚本实测确认）。`syncFromState` 把
   `undefined` 写进 `phase`，RoomView 的 `phase !== 'WAITING'` 立即为真 → 误跳游戏页。
2. **离开页面没有释放连接**
   `GameView` / `ResultView` 的「返回大厅」只做 `router.push`，顶栏「首页 / 大厅」
   更是普通 `RouterLink`。连接与玩家记录留在服务端，重进时又新建一条连接 → 同名两人。
3. **重连宽限期内的离线残留未清理**
   刷新页面时旧连接走 `allowReconnection(60)`，期间以 `online = false` 留在房间；
   同名玩家重新加入时直接新增，形成同名重复。

### 修复

| 位置 | 改动 |
|---|---|
| `stores/room.ts` | 新增 `isStateSynced`；`syncFromState` 以「房间号已到达」为同步判据，未同步时直接 return；所有字段按可选处理，避免 undefined 覆盖 |
| `stores/room.ts` | 新增 `answerFeedback` 已在 P2 加入；本次补充 `isStateSynced` 的 bind/leave 重置 |
| `views/RoomView.vue` | 跳转条件改为 `isStateSynced && phase !== 'WAITING'` |
| `router/index.ts` | 新增全局 `beforeEach`：离开 room/game/result 路由时自动 `leaveRoom()`，覆盖顶栏导航等所有出口 |
| `rooms/room-rules.ts` | 新增纯函数 `findOfflineDuplicates`（只清理同名且离线的玩家） |
| `rooms/GameRoom.ts` | `onJoin` 中先 `removeOfflineDuplicate(nickname)` 再插入新玩家 |

### 验证

| 项目 | 结果 |
|---|---|
| 新增 `verify-join-regression.mjs` | 6/6 通过（含 `phase=undefined` 实测、同名重进只剩一人） |
| `pnpm -r test` | 89 通过（server 77 + shared 12） |
| `pnpm -r typecheck` / `lint` | 全绿 |
| `verify-rooms.mjs` | 12/12 通过 |
| `verify-game.mjs` | 18/18 通过 |

### 遗留说明

- 在线同名玩家仍允许共存（同一房间重名是既有行为），去重只针对离线残留。
- 玩家主动关闭标签页时旧连接仍会占用 60 秒宽限期；若期间同名重进会被清理，
  但那条旧连接的 `allowReconnection` Promise 要等超时才落定，属预期行为。
