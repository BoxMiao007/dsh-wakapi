# 功能详解

本插件有三块核心功能：仪表盘面板、持续统计、AI 编码上报。工具清单见 [TOOLS.md](TOOLS.md)。

## 仪表盘面板

- **入口**：左侧栏「Wakapi」图标 → 主区域面板（`enablePanel=true` 时注册）。
- **内容**：今日 / 本周 / 累计编码时长；Top 语言与项目（近 30 天）；近 12 个月活动图（按月零填充）。
- **数据源**：Host 注册的 owner 鉴权路由 `GET /api/wakapi/dashboard`（与工具 `wakapi_dashboard` 同源），面板用相对路径 `fetch('api/wakapi/dashboard')` 取数，**密钥只留在 Host**，不进前端。
- **刷新**：每 30 秒自动刷新，也可手动刷新。
- **打开官方界面**：跳转到配置的 `baseUrl`（Electron 下可能在本应用内打开）。

## 持续统计（wakatime-cli）

监听指定目录，文件改动时调用本机 `wakatime-cli` 上报心跳，复用其语言/项目识别、离线缓冲与限速同步。

```text
wakapi_tracking_start { "paths": ["D:\\dev\\github\\myproj"] }   # 开启并持久化
wakapi_tracking_status {}                                         # 运行状态/发送计数
wakapi_tracking_stop {}                                           # 停止（持久化为关闭）
wakapi_tracking_send { "entity": "D:\\dev\\github\\myproj\\a.ts" } # 立即发一条测试心跳
```

- **持久化**：目录与开关写入 `~/.dsh/dsh-wakapi/tracking.json`（非敏感）；`autoStart=true` 时下次启动自动恢复。
- **文件筛选**：只跟踪常见代码/文本扩展名，忽略 `.git`、`node_modules`、`dist` 等目录。
- **调用 CLI 的关键参数**：`--entity`、`--time`、`--write`、`--category coding`、`--plugin dsh-wakapi/1.0.0`、`--api-url <baseUrl>/api/v1/`、`--key <api_key>`、`--heartbeat-rate-limit-seconds`、`--sync-offline-activity 1000`、`--sync-ai-disabled`、`--timeout 30`。
- **安全与性能**：
  - 用 `--sync-ai-disabled` **关闭 CLI 默认的 AI 转录扫描**（否则每次会扫描本机 Pi/Zed 等日志，约 40s+ 卡顿）。
  - **不传** `--project-folder`；不会把任何目录指给 CLI 去做会话解析。
  - CLI 派生**限流**：≤1 次/5 秒、同文件去重、队列上限 200、停止时清空队列与定时器；子进程 `windowsHide: true`，不弹窗。
- **限制**：依赖本机 `wakatime-cli`（默认探测 `~/.wakatime/wakatime-cli.exe` 或 PATH）；API Key 以 `--key` 传给子进程（不写文件/日志，但同一用户进程可见）；默认每 `120s`（`heartbeatRateLimitSeconds`）才向 API 同步一次，其余进 CLI 离线库；会复用并上传 `~/.wakatime` 离线库中已有的心跳。

## AI 编码上报（DSH 会话）

参照 WakaTime 的 `claude-code-wakatime` / `opencode-wakatime` 范式，把 DSH 对话里产生的 AI 编码活动上报到 Wakapi（`category = "ai coding"`）。默认开启（`aiReportEnabled`）。

**采集**：订阅 DSH 的 `session/event`，在**每个 turn 结束**时汇总：

- `workspaceChanges` 的改动文件与增删行（`ai_line_changes = added - deleted`，有符号）；
- `assistant` 消息的 `usage` 求和 → `ai_input_tokens` / `ai_output_tokens` / `ai_cached_input_tokens`；
- 真实用户提示词的**字符数**（只计长度、不存文本）→ `ai_prompt_length`；
- 模型（provider/model）→ `ai_model`，会话 id → `ai_session`；
- 项目/分支：按**改动文件所属 git 仓库**取 `project`/`branch`。

**投递**：以 `category="ai coding"` **直接把心跳 POST 到 Wakapi 心跳接口**。原因：`wakatime-cli --extra-heartbeats` 的输入结构不接受 `ai_model`/`ai_session`/token/`ai_prompt_length`，而这些是官方 AI 心跳的关键字段；Wakapi 心跳模型本身接受 `ai_*`。

**识别字段**：请求带 WakaTime 风格 `User-Agent`（`wakatime/v2.28.4 (<os>) dsh-wakapi/1.0.0`）与 `X-Machine-Name`（主机名），因此 Wakapi 能识别操作系统（如 `Windows`）、编辑器（`dsh-wakapi`）与机器名；`language` 按扩展名推断，未知回退 `Text`。

**纯对话轮（无文件改动）**：该轮 token/提示词长度归到**本会话最近改过的真实文件**；若本会话尚未改动任何文件，则该轮**跳过**（不产生合成文件实体）。

**范围**：仅统计 DSH 顶层会话，跳过 subagent。

**时长的计法**：Wakapi 的编码时长按**相邻心跳的时间间隔**累计，单个时间点的心跳时长为 0。为此每个 turn 会在「turn 开始」和「turn 结束」各对一个真实文件发一条锚点心跳，使该 turn 的墙钟时长能被计入（受 Wakapi 15 分钟上限约束）。

**重载不丢 turn**：每个会话的 turn 缓冲会持久化到 `~/.dsh/dsh-wakapi/ai-state.json`；因此插件重装/重载时即使当前 turn 尚未结束，也会在 turn 结束时续采上报（此前纯内存缓冲会在重载时丢弃该 turn）。

```text
wakapi_ai_status {}                         # 已上报 turn 数 / 最近错误 / 待重试
wakapi_ai_probe { "entity": "D:\\x\\a.ts" } # 发一条样例 ai 心跳验证字段与投递
```

**限制**：插件中途加载时当前 turn 可能漏采、下一 turn 起正常；失败心跳在内存队列每 60s 重试（进程退出会丢未发批次）；与编辑器插件/其它 AI 工具的统计可能有少量重叠（不同 `ai_session`）。

## 已知限制

- `wakapi_metrics` 需实例开启 `security.expose_metrics`，否则 404。
- 非管理员账号只能查本用户数据；`{user}` 缺省为当前鉴权用户。
- `wakapi_leaders` 依赖实例排行榜配置，部分实例可能 500。
- `wakapi_user_agents` / `wakapi_shields_badge` 等端点受实例公开共享/范围限制，个别实例会返回 4xx/5xx。
- 面板「打开官方完整界面」在 Electron 下可能在本应用内打开。
- 持续统计与 AI 上报的具体限制见上文各自小节。
