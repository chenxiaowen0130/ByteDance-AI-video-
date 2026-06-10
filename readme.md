---

## AIGC 商品视频工程使用说明

### 环境要求

| 工具 | 版本 |
|------|------|
| Node.js | ≥ 20 |
| pnpm | 9.15.0（`npm i -g pnpm@9.15.0`） |

---

### 1. 克隆与安装

```bash
git clone <repo-url> aigc-commerce-video
cd aigc-commerce-video
pnpm install
```

pnpm 会自动根据 pnpm-workspace.yaml 安装 `apps/*` 和 `packages/*` 下所有包的依赖，并在 packages 间建立符号链接。

---

### 2. 环境变量配置

复制 .env.example 到 `apps/server/.env`：

```bash
cp .env.example apps/server/.env
```

关键变量说明：

```
PORT=3001                             # 服务器端口，默认 3001
DATABASE_URL=postgresql://aigc:aigc_dev@localhost:5432/aigc_commerce
                                      # PostgreSQL 连接串；后端和 worker 启动必填
DATA_DIR=./data                       # 上传、渲染等运行时数据目录
UPLOAD_DIR=./data/uploads             # 上传文件存放目录
OUTPUT_DIR=./data/output              # 渲染输出目录
FRONTEND_ORIGIN=http://localhost:3000 # 允许跨域的前端地址
QUEUE_ADAPTER=memory                  # 本地开发默认内存队列；生产建议 bullmq
REDIS_URL=redis://localhost:6379      # 使用 bullmq 时必填

# 火山引擎 AI 接口（留空则使用 mock 模式，完全可离线运行）
VOLC_ACCESS_KEY_ID=
VOLC_SECRET_ACCESS_KEY=
VOLC_API_KEY=

# 可选：Embedding 检索（OpenAI 兼容）
# 留空时自动回退到本地 deterministic embedding（可离线演示）
EMBEDDING_API_KEY=
EMBEDDING_BASE_URL=
EMBEDDING_MODEL=text-embedding-3-small

NODE_ENV=development
```

> **Mock 模式**：不填写 `VOLC_*` 变量时，图像生成使用 picsum.photos 占位图，TTS 返回空音频，视频生成返回模拟 URL。所有功能均可正常演示，无需付费账号。
>
> **Embedding 回退策略**：不填写 `EMBEDDING_*` 时，系统会尝试复用 `OPENAI_API_KEY` 或 `VOLC_API_KEY` 访问 OpenAI 兼容 embeddings 接口；若仍不可用，则自动使用本地 deterministic embedding，检索能力保持可用（精度较低）。

---

### 3. 开发模式启动

后端和 worker 需要 PostgreSQL。使用仓库内置 Docker Compose 先启动数据库和 Redis：

```bash
docker compose up -d postgres redis
```

如果只调试前端界面，可跳过数据库并单独启动前端：

```bash
pnpm --filter web dev
```

启动完整开发环境：

```bash
pnpm dev
```

Turborepo 会并行启动所有服务：

| 服务 | 地址 |
|------|------|
| 前端（Next.js） | http://localhost:3000 |
| 后端（Hono） | http://localhost:3001 |

或单独启动：

```bash
# 仅后端
pnpm --filter server dev

# 仅前端
pnpm --filter web dev
```

---

### 4. 数据库

数据库为 **PostgreSQL**。本地开发推荐使用 `docker-compose.yml` 中的 `postgres` 服务，镜像为 `pgvector/pgvector:pg16`，用于支持向量检索能力。

默认连接串：

```bash
postgresql://aigc:aigc_dev@localhost:5432/aigc_commerce
```

服务端启动时会执行 `packages/db/migrations` 中的 Drizzle 迁移。若修改 schema，请运行：

```bash
pnpm --filter db db:generate
```

包含以下表：

| 表名 | 说明 |
|------|------|
| `projects` | 项目 |
| `assets` | 上传素材 |
| `scripts` | AI 生成脚本 |
| `renderJobs` | 渲染任务 |
| `generatedAssets` | AI 生成图像/视频/音频 |
| `jobTraces` | AI 流水线执行追踪（Dashboard 展示） |

---

### 5. 主要 API 端点

```
GET    /api/health                    # 健康检查 + uptime
GET    /api/health/metrics            # 运行时计数器快照

POST   /api/projects                  # 创建项目
GET    /api/projects/:id

POST   /api/assets/upload             # 上传素材（multipart/form-data）
                                      # 仅接受 image/* video/* audio/*，最大 500 MB
DELETE /api/assets/:id

POST   /api/scripts/generate          # 启动脚本生成（异步，202）
GET    /api/scripts/:id               # 轮询状态
POST   /api/scripts/compare           # A/B 双风格对比生成
POST   /api/scripts/:id/review        # 合规关键词审核

POST   /api/generate/scenes           # AI 图像/视频生成（异步，202）
POST   /api/generate/tts              # TTS 合成（异步，202）
GET    /api/generate/scene-assets     # 轮询生成进度
POST   /api/generate/retry/:assetId   # 重试失败素材

POST   /api/render                    # 创建渲染任务
GET    /api/render/:jobId             # 查询渲染状态
GET    /api/render/:jobId/stream      # SSE 实时进度流

GET    /api/traces/recent             # 最近 AI 活动追踪记录
```

---

### 6. 前端功能面板

在浏览器打开 http://localhost:3000，左侧面板依次为：

| 面板 | 功能 |
|------|------|
| **Assets** | 上传/管理素材，自动触发图像语义分析 |
| **Script** | 查看、编辑 AI 生成的剧本与分镜 |
| **Workflow** | 一键启动 AI 生成流水线；支持 A/B 风格对比；合规审核 |
| **Storyboard** | 分镜预览 |
| **Creation** | 场景视觉生成、TTS 配音、BGM 选择、失败重试 |
| **Inspector** | 选中节点属性编辑 |
| **Dashboard** | 渲染成功率统计、Server 计数器、最近 AI 活动追踪 |

预览区支持 Remotion Player 实时预览；底部 Timeline 编辑轨道；右上角导出按钮可触发服务端 MP4 渲染，完成后自动提供下载链接，刷新页面会自动恢复未完成的渲染任务。

---

### 7. 生产构建

```bash
pnpm build
```

构建产物：
- 前端：.next（`pnpm --filter web start` 启动）
- 后端：直接用 `tsx` 或编译后 `node dist/index.js` 启动

生产环境务必在 `apps/server/.env` 中设置：

```
NODE_ENV=production
FRONTEND_ORIGIN=https://your-domain.com
```

---

### 8. 代码质量命令

```bash
pnpm typecheck   # 全量 TypeScript 类型检查（两个 app 均需通过）
pnpm lint        # ESLint
pnpm format      # Prettier 格式化
```

CI 流水线（GitHub Actions）在每次 push/PR 时自动运行 typecheck + build，配置见 ci.yml。

---

### 9. 目录结构速查

```
apps/
  web/          Next.js 14 前端（端口 3000）
  server/       Hono 后端（端口 3001）
packages/
  db/           PostgreSQL schema + drizzle ORM + pgvector
  agent-core/   5 步 AI 工作流运行时
  editor-core/  TimelineEngine 状态管理
  video-engine/ Remotion 视频合成
  shared/       公共类型定义
.env.example    所有环境变量模板
```

Updated todo list
