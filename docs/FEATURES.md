# 功能详解

本插件只有两块功能：仪表盘面板（读取）与持续统计（文件上报）。不含 AI 对话上报，也不暴露任何 AI 工具。

## 仪表盘面板

- **入口**：左侧栏「Wakapi」图标 → 主区域面板（`enablePanel=true` 时注册）。
- **内容**：今日 / 本周 / 累计编码时长；Top 语言与项目（近 30 天）；近 12 个月活动图（按月零填充）。
- **数据源**：Host 注册的 owner 鉴权路由 `GET /api/wakapi/dashboard`，面板用相对路径 `fetch('api/wakapi/dashboard')` 取数，**密钥只留在 Host**，不进前端。
- **刷新**：每 30 秒自动刷新，也可手动刷新。
- **打开官方界面**：跳转到配置的 `baseUrl`（Electron 下可能在本应用内打开）。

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

## 已知限制

- 只上报**监听目录内、常见代码/文本文件的改动**；忽略 `.git`/`node_modules`/`dist` 等；不含未监听目录与纯阅读/思考。
- 上报并非实时：`wakatime-cli` 默认每 `120s` 同步一次（其余进离线库，最终补发、不丢）。要更实时可调小 `heartbeatRateLimitSeconds`。
- 面板「打开官方完整界面」在 Electron 下可能在本应用内打开。
- API Key 需先在 DSH credential store 配置好（引用名见 `apiKeyRef`），否则面板与上报都无法工作。
