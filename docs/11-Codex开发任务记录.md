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
