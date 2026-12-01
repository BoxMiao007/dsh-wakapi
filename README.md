<!-- vibe-coding-declaration:begin -->
> [!IMPORTANT]
> 本仓库由 AI 开发与维护，所有代码变更均由 AI 执行。
<!-- vibe-coding-declaration:end -->

# dsh-wakapi

一个 [DeepSeek Harness (DSH)](https://github.com/deepseek-ai) 插件 Bundle：把**自建 [Wakapi](https://wakapi.dev)** 的编码统计接进 DSH。它做三件事：

1. **读取**：在 DSH 主区域提供一个 Wakapi 仪表盘面板。
2. **上报（AI，自动）**：按 DSH 对话 turn 自动上报 AI 编码活动（改动文件、增删行、token、模型），**无需指定目录**。
3. **上报（文件监听，可选）**：监听你指定的目录，把文件改动通过本机 `wakatime-cli` 上报（用于编辑器/DSH 之外的普通文件改动，需配置 `trackingPaths`）。

> 不提供任何供 AI 调用的工具（避免污染工具列表）。

## 功能

- **仪表盘面板（读取）**：左侧栏「Wakapi」图标 → 主区域显示今日/本周/累计编码时长、Top 语言与项目、近 12 个月活动图，以及 AI 用量（今日输入/输出/缓存 token、改动行数、会话，按模型拆分）；每 30 秒自动刷新。
- **AI 编码上报（自动上报）**：订阅 DSH 会话事件，按对话 turn 汇总 DSH 的改动文件/增删行/token/提示词长度/模型，以 `ai coding` 直连 Wakapi。**自动、无需指定目录**（`aiReportEnabled`，默认开）。等价于 `claude-code-wakatime`/`opencode-wakatime` 对各自工具的集成。
- **文件监听（可选上报）**：监听配置 `trackingPaths` 指定的目录，文件改动时调用本机 `wakatime-cli` 上报心跳。用于"编辑器/DSH 之外"的普通文件改动；不配置则不上报。`autoStart` 随 DSH 启动自动恢复。

> API Key 只存 DSH credential store，不写进配置、不打印、不入库。

## 安装

本仓库是一个本地 Bundle，源码即安装源。在本机 DSH 里用插件管理器安装本目录即可。

## 配置

安装层配置（`cordis.patch.yml`）。本仓库默认指向作者自建实例，使用前请改成你的地址。

| 键 | 类型 | 默认 | 说明 |
| --- | --- | --- | --- |
| `baseUrl` | string | `http://localhost:3000` | Wakapi 根地址（不含 `/api`）。本仓库当前示例：`http://192.168.1.4:3000` |
| `apiKeyRef` | string | `WAKAPI_API_KEY` | 存放 API Key 的 credential 引用名 |
| `timeoutMs` | number | `15000` | 单次 HTTP 请求超时（毫秒） |
| `enablePanel` | boolean | `true` | 是否注册仪表盘面板与其数据路由 |
| `autoStart` | boolean | `true` | DSH 启动时若已持久化监听目录则自动恢复持续统计 |
| `trackingPaths` | string | 空 | 持续统计监听目录（多个绝对路径用分号/换行分隔） |
| `wakatimeCliPath` | string | 空 | `wakatime-cli` 路径；留空自动探测 `~/.wakatime` 或 PATH |
| `heartbeatRateLimitSeconds` | number | `120` | 心跳向 API 同步的最小间隔（其余进 CLI 离线库） |
| `aiReportEnabled` | boolean | `true` | 是否上报 DSH 会话的「AI 编码」活动（自动，无需目录） |

**API Key**：存放在 DSH credential store（引用名见 `apiKeyRef`，默认 `WAKAPI_API_KEY`）。面板读取和文件上报都用它。

## 使用

- **看数据**：点左侧栏「Wakapi」图标即可（面板通过 Host 路由读 Wakapi，密钥不进前端）。
- **改设置（不用手改配置）**：面板右上角「设置」可在页面内修改下面**所有配置项**与 **API Key**；保存后插件会重启以生效。
- **AI 上报**：安装即自动，随对话按 turn 上报 DSH 的 AI 编码活动，无需任何目录配置（`aiReportEnabled`）。
- **文件上报（可选）**：在配置 `trackingPaths` 填要监听的项目目录（如 `D:\dev\github\myproj`；多个用分号/换行分隔），插件会在文件改动时上报；不填则不启用。

## 文档导航

| 文档 | 内容 |
| --- | --- |
| [docs/FEATURES.md](docs/FEATURES.md) | 面板与持续统计的功能细节与限制 |
| [docs/decisions.md](docs/decisions.md) | 架构决策记录（ADR） |
| [docs/DETAIL.zh.md](docs/DETAIL.zh.md) · [docs/DETAIL.md](docs/DETAIL.md) | 插件详情页（商店展示，中/英） |
| [AGENTS.md](AGENTS.md) | 本仓库 AI 协作契约与完成定义 |

## 已知限制

- **AI 上报**：仅统计 DSH 顶层会话（跳过 subagent）；插件中途加载时当前 turn 可能漏采、下一 turn 起正常；失败心跳内存队列每 60s 重试（退出会丢未发批次）；与编辑器插件/其它 AI 工具可能有少量重叠（不同 `ai_session`）。
- **文件监听（可选）**：只上报监听目录内、常见代码/文本文件的改动；忽略 `.git`/`node_modules`/`dist` 等；`wakatime-cli` 默认每 `120s` 同步一次（其余进离线库，最终补发、不丢）。
- 面板「打开官方完整界面」跳转到 `baseUrl`；Electron 下可能在本应用内打开。
- 判断"是否在上报"请看 **Overview/仪表盘** 的今日/近 7 天;Wakapi 的 `/projects` 页**不含今天**且有 12h 缓存,不适合看实时上报。

## 目录结构

```text
index.js            Host 半：Config、面板数据路由、凭据、持续统计（文件监听 + wakatime-cli）
client.js           Web 半：主区域仪表盘面板 + 左侧栏入口
cordis.patch.yml    Bundle 安装层（注入配置）
locale/en.json      展示元数据（英）
locale/zh.json      展示元数据（中）
icon.svg            插件图标
docs/               文档（功能详解、决策、详情页、预览图）
README.md           本文（面向使用者）
AGENTS.md           AI 协作契约（面向 agent）
```

## 开发

本仓库由 AI 维护、维护者只提需求与验收，约定见 [AGENTS.md](AGENTS.md)。本 Bundle 无运行时依赖（`@deepseek-ai/*` 由 DSH 提供），无需 `pnpm install`；改动后用 `node --check index.js && node --check client.js` 自检，并用插件管理器重装验证。
