# 画个痛快（Drawing Party）

多人实时在线「你画我猜」派对竞技游戏，面向公司内网，支持 PC 与手机浏览器，单房间最多 20 人。

> 当前进度：**P0 初始化 + P1 用户与房间 + P2 游戏状态机已完成**（完整流程
> 报名 → 选词 → 绘画 → 猜词计分 → 结算 → 最终排名已跑通；Canvas 绘画同步待 P3）。

## 技术栈

- 前端：Vue 3 + TypeScript + Vite + Pinia + Vue Router + HTML5 Canvas
- 后端：Node.js + TypeScript + Express + Colyseus
- 数据：MySQL + Prisma ORM
- 部署：Docker + Docker Compose + Nginx
- 包管理：pnpm（Monorepo）

## 目录结构

```
drawing-party/
├── apps/
│   ├── web/              # 前端（Vue 3 + Vite）
│   └── server/           # 后端（Express + Colyseus + Prisma）
├── packages/
│   ├── constants/        # 游戏阶段、房间配置、积分、错误码
│   ├── protocol/         # 统一消息信封、消息类型、绘画数据结构
│   └── shared/           # 答案归一化、通用工具
├── database/seeds/       # 数据库种子脚本
├── deploy/
│   ├── docker/           # Dockerfile.server / Dockerfile.web
│   └── nginx/            # nginx.conf
├── docs/                 # 11 篇项目文档
├── scripts/
├── apps/web/scripts/     # 端到端验证脚本（连通性 / 房间系统）
├── docker-compose.yml
├── pnpm-workspace.yaml
└── README.md
```

## 环境要求

- Node.js >= 18.18（推荐 20 LTS）
- pnpm >= 9
- MySQL 5.7+（本地可用 Laragon；容器为 MySQL 8）

## 快速开始（本地开发）

```bash
# 1. 安装依赖
pnpm install

# 2. 准备数据库（示例使用 root 无密码的本地 MySQL）
#    创建库：drawing_party 与 drawing_party_shadow
pnpm db:migrate     # 生成并应用迁移
pnpm db:seed        # 写入示例词库与房间

# 3. 配置环境变量
#    复制根 .env.example 到各子应用，或参考 apps/server/.env

# 4. 一键启动前后端（会先构建共享包）
pnpm dev

# 或分别启动：
pnpm dev:server     # 后端 http://localhost:2567
pnpm dev:web        # 前端 http://localhost:5173
```

## 常用命令

| 命令 | 说明 |
|---|---|
| `pnpm dev` | 构建共享包并并行启动前后端 |
| `pnpm build` | 构建全部包与应用 |
| `pnpm test` | 运行全部测试 |
| `pnpm typecheck` | 全量类型检查 |
| `pnpm lint` / `pnpm format` | 代码检查 / 格式化 |
| `pnpm db:migrate` / `pnpm db:seed` / `pnpm db:generate` | 数据库迁移 / 种子 / 生成客户端 |

## 验证

```bash
# 后端健康检查
curl http://localhost:2567/api/health

# 大厅房间列表
curl http://localhost:2567/api/rooms

# P0 连通性：创建/加入/消息链路
node apps/web/scripts/verify-room.mjs

# P1 房间系统：创建/加入/准备/开始/房主转移/密码/大厅列表（12 项断言）
node apps/web/scripts/verify-rooms.mjs

# P2 游戏流程：开始/报名/选词/绘画/猜词计分/结算/最终排名（18 项断言）
node apps/web/scripts/verify-game.mjs

# 加入流程回归：不误跳游戏页、同名重进不重复（6 项断言）
node apps/web/scripts/verify-join-regression.mjs
```

## HTTP 接口

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/health` | 健康检查（`status` / `db` / `version` / `protocolVersion`） |
| GET | `/api/rooms` | 房间列表与在线总人数 |

## 房间功能（P1）

- 创建房间：服务端生成 6 位房间号，可选设置密码（scrypt 哈希，仅存内存）。
- 加入房间：按房间 id 加入；有密码需提供密码；首位玩家自动成为房主。
- 准备机制：非房主可准备/取消准备；房主默认已准备。
- 开始游戏：需 `phase=WAITING`、在线人数达下限（默认 2）、所有在线玩家已准备。
- 房主转移：房主离开后自动交给剩余首位在线玩家。
- 断线宽限：网络异常时保留 60 秒重连窗口，期间标记为离线。
- 大厅列表：`GET /api/rooms`，前端每 5 秒轮询。

## 游戏流程（P2）

状态机由服务端 `GameManager` 独占，阶段切换只经 `transitionTo()` 单一入口，
每次切换清理旧定时器、递增 `serverVersion` 并广播 `game.phase_changed`。

| 阶段 | 时长（默认） | 说明 |
|---|---|---|
| `STARTING` | 2 秒 | 开局倒计时 |
| `VOLUNTEER` | 8 秒 | 报名画师，可报名/取消 |
| `WORD_SELECTION` | 10 秒 | 三选一候选词**仅发给画师**，超时自动取第一个 |
| `DRAWING` | 60 秒 | 其他玩家抢答，猜中即时计分 |
| `ROUND_RESULT` | 5 秒 | 公布答案与本轮得分 |
| `NEXT_ROUND` | 2 秒 | 轮次间隔 |
| `GAME_FINISHED` | — | 广播最终排名 |

规则要点：

- **画师选择**：已报名且未画过 > 未画过 > 已报名 > 全部在线；无人报名时随机指定，避免卡局。
- **答案隔离**：正确答案只存于 `GameManager` 私有字段，广播仅含 `wordMask`（字数占位）。
- **计分**：猜中按名次 100/80/60（第 4 名及以后 40），画师每有一人猜中 +20；仅服务端计算。
- **提前结算**：非画师全部猜中即结束本轮（`ALL_GUESSED`）。
- **异常兜底**：画师离开立即结算且画师不加分（`ARTIST_LEFT`）；选词超时自动选词；
  全员都当过画师后重置轮换记录。

## 当前已知限制

- 房间仅在内存，服务重启即丢失。
- 大厅列表刷新有最多 5 秒延迟。
- 昵称尚未持久化，刷新页面需重新输入。
- Canvas 绘画同步未实现，游戏页画布仍为占位（P3）。
- 绘画阶段的断线暂停/重连恢复尚未实现（P5），当前画师断线直接结算本轮。

## Docker 部署

```bash
cp .env.example .env
docker compose build
docker compose up -d
docker compose exec server npx prisma migrate deploy
# 访问 http://localhost:8080
```

## 文档

详见 [docs/](docs/)：项目定位、PRD、核心玩法、状态机、通信协议、数据库、前后端架构、部署、测试验收、开发任务记录。

## 开发阶段

P0 项目初始化（完成）→ P1 用户与房间（完成）→ P2 状态机（完成）→ P3 绘画 →
P4 猜词与积分完善 → P5 断线重连 → P6 UI/体验 → P7 压测与部署。
