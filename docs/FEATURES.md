# 功能详解

本插件有三块功能：仪表盘面板（读取）、AI 编码上报（自动上报，无需目录）、文件监听（可选上报，需目录）。不暴露任何 AI 工具。

## 仪表盘面板

- **入口**：左侧栏「Wakapi」图标 → 主区域面板（`enablePanel=true` 时注册）。
- **内容**：今日 / 本周 / 累计编码时长；Top 语言与项目（近 30 天）；近 12 个月活动图（按月零填充）；AI 用量（今日输入/输出/缓存 token、改动行数、会话数，按模型拆分）。AI 用量直接聚合当天 `ai coding` 心跳，按 Wakapi 用户时区取“今天”，缓存 5 分钟。
- **数据源**：Host 注册的 owner 鉴权路由 `GET /api/wakapi/dashboard`，面板用相对路径 `fetch('api/wakapi/dashboard')` 取数，**密钥只留在 Host**，不进前端。
- **刷新**：每 30 秒自动刷新，也可手动刷新。
- **打开官方界面**：跳转到配置的 `baseUrl`（Electron 下可能在本应用内打开）。
- **面板内设置**：面板右上角「设置」可在线编辑 `baseUrl`、`timeoutMs`、`trackingPaths`、`wakatimeCliPath`、`heartbeatRateLimitSeconds`、`aiReportEnabled`、`autoStart`、`enablePanel`，以及 **API Key**（写入 DSH credential store，不回显）。每项带「?」角标，悬停显示说明；每项有「恢复默认」，另可「全部恢复默认」。保存走 DSH `configEditor`，普通配置项保存后插件会重启生效，无需手动改配置文件。

## 持续统计（wakatime-cli）

监听指定目录，文件改动时调用本机 `wakatime-cli` 上报心跳，复用其语言/项目识别、离线缓冲与限速同步。目录在配置 `trackingPaths` 指定（多个用分号/换行分隔），`autoStart=true` 时随 DSH 启动自动恢复。

- **持久化**：目录与开关写入 `~/.dsh/dsh-wakapi/tracking.json`（非敏感）；`autoStart=true` 时下次启动自动恢复。
- **文件筛选**：只跟踪常见代码/文本扩展名，忽略 `.git`、`node_modules`、`dist` 等目录。
- **调用 CLI 的关键参数**：`--entity`、`--time`、`--write`、`--category coding`、`--plugin DeepSeek-Harness/1.0.0`、`--api-url <baseUrl>/api/v1/`、`--key <api_key>`、`--heartbeat-rate-limit-seconds`、`--sync-offline-activity 1000`、`--sync-ai-disabled`、`--timeout 30`。
- **编辑器名**：Wakapi 的"编辑器"取自心跳 User-Agent 里 `/` 前的 token，而 token 不能含空格，因此显示为 `DeepSeek-Harness`。若想显示带空格的 `DeepSeek Harness`，在 Wakapi 的「别名(Aliases)」里加一条 editor 别名：值 `DeepSeek-Harness` → 名称 `DeepSeek Harness`。
- **安全与性能**：
  - 用 `--sync-ai-disabled` **关闭 CLI 默认的 AI 转录扫描**（否则每次会扫描本机 Pi/Zed 等日志，约 40s+ 卡顿）。
  - **不传** `--project-folder`；不会把任何目录指给 CLI 去做会话解析。
  - CLI 派生**限流**：≤1 次/5 秒、同文件去重、队列上限 200、停止时清空队列与定时器；子进程 `windowsHide: true`，不弹窗。
- **限制**：依赖本机 `wakatime-cli`（默认探测 `~/.wakatime/wakatime-cli.exe` 或 PATH）；API Key 以 `--key` 传给子进程（不写文件/日志，但同一用户进程可见）；默认每 `120s`（`heartbeatRateLimitSeconds`）才向 API 同步一次，其余进 CLI 离线库（最终补发、不丢）；会复用并上传 `~/.wakatime` 离线库中已有的心跳。

## AI 编码上报（DSH 会话）

参照 WakaTime 的 `claude-code-wakatime` / `opencode-wakatime` 范式，把 DSH 对话里产生的 AI 编码活动上报到 Wakapi（`category = "ai coding"`）。默认开启（`aiReportEnabled`）。**自动、无需指定目录**——它订阅 DSH 会话事件，由 DSH 直接告知每个 turn 改了哪些文件。

**采集**：订阅 `session/event`，每个 turn 结束时汇总：

- `workspaceChanges` 的改动文件与增删行（`ai_line_changes = added - deleted`，有符号）；
- `assistant` 消息 `usage` 求和 → `ai_input_tokens` / `ai_output_tokens` / `ai_cached_input_tokens`；
- 真实用户提示词字符数（只计长度、不存文本）→ `ai_prompt_length`；
- 模型 → `ai_model`，会话 id → `ai_session`；
- 项目/分支：按改动文件所属 git 仓库取 `project`/`branch`。

**投递**：以 `ai coding` 直连 Wakapi 心跳接口（`wakatime-cli --extra-heartbeats` 不接受 `ai_*` 字段，故直连）。请求带 WakaTime 风格 `User-Agent`（`… DeepSeek-Harness/1.0.0`）与 `X-Machine-Name`，Wakapi 识别为编辑器 `DeepSeek-Harness`、机器名。

**纯对话轮（无文件改动）**：该轮 token/提示词长度归到本会话最近改过的真实文件；若本会话尚未改动任何文件则该轮跳过（不产生合成实体）。

**范围与时长**：仅统计 DSH 顶层会话（跳过 subagent）；每个 turn 在起/止各对真实文件发一条锚点心跳，使该 turn 墙钟时长可被 Wakapi 计入。

**重载不丢 turn**：turn 缓冲持久化到 `~/.dsh/dsh-wakapi/ai-state.json`，插件重装/重载不会丢当前 turn。

## 已知限制

- **AI 上报**：仅统计 DSH 顶层会话；插件中途加载时当前 turn 可能漏采、下一 turn 起正常；失败心跳内存队列每 60s 重试（退出会丢未发批次）；与编辑器插件/其它 AI 工具可能有少量重叠（不同 `ai_session`）。
- **文件监听（可选）**：只上报监听目录内、常见代码/文本文件的改动；忽略 `.git`/`node_modules`/`dist` 等；`wakatime-cli` 默认每 `120s` 同步一次（其余进离线库，最终补发、不丢）。
- 面板「打开官方完整界面」在 Electron 下可能在本应用内打开。
- API Key 需先在 DSH credential store 配置好（引用名见 `apiKeyRef`），否则面板与上报都无法工作。
