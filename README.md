<!-- vibe-coding-declaration:begin -->
> [!IMPORTANT]
> 本仓库由 AI 开发与维护，所有代码变更均由 AI 执行。
<!-- vibe-coding-declaration:end -->

# dsh-wakapi

一个 [DeepSeek Harness (DSH)](https://github.com/deepseek-ai) 插件 Bundle：把**自建 [Wakapi](https://wakapi.dev)** 的编码统计接进 DSH。它既是给 AI 用的一组 `wakapi_*` 工具，也在 DSH 主区域提供一个 Wakapi 仪表盘面板，并能把「文件改动」和「DSH 对话里的 AI 编码活动」上报到你的 Wakapi。

- **28 个 `wakapi_*` 工具**：查询统计/项目/心跳/徽章/指标/排行榜，写入心跳，配置密钥，持续统计与 AI 上报。
- **仪表盘面板**：今日 / 本周 / 累计时长、Top 语言与项目、近 12 个月活动图。
- **持续统计**：监听指定目录，文件改动时用本机 `wakatime-cli` 上报。
- **AI 编码上报**：按对话 turn 汇总 DSH 的改动/行数/token/模型，以 `ai coding` 类别直连 Wakapi。

> API Key 只存 DSH credential store，不写进配置、不打印、不入库。

## 安装

本仓库是一个本地 Bundle，源码即安装源。在本机 DSH 里用插件管理器安装本目录，安装后：

1. 在配置里把 `baseUrl` 指向你的 Wakapi（见下）；
2. 首次使用先调用 `wakapi_set_api_key` 写入 API Key；
3. 左侧栏出现「Wakapi」图标，点开即可看到仪表盘。

## 配置

安装层配置（`cordis.patch.yml`）。本仓库默认指向作者自建实例，使用前请改成你的地址。

| 键 | 类型 | 默认 | 说明 |
| --- | --- | --- | --- |
| `baseUrl` | string | `http://localhost:3000` | Wakapi 根地址（不含 `/api`）。本仓库当前示例：`http://192.168.1.4:3000` |
| `apiKeyRef` | string | `WAKAPI_API_KEY` | 存放 API Key 的 credential 引用名 |
| `timeoutMs` | number | `15000` | 单次 HTTP 请求超时（毫秒） |
| `enablePanel` | boolean | `true` | 是否注册仪表盘面板与其数据路由 |
| `autoStart` | boolean | `true` | DSH 启动时若已持久化监听目录则自动恢复持续统计 |
| `trackingPaths` | string | 空 | 持续统计默认监听目录（多个绝对路径用分号/换行分隔） |
| `wakatimeCliPath` | string | 空 | `wakatime-cli` 路径；留空自动探测 `~/.wakatime` 或 PATH |
| `heartbeatRateLimitSeconds` | number | `120` | 心跳向 API 同步的最小间隔（其余进 CLI 离线库） |
| `aiReportEnabled` | boolean | `true` | 是否上报 DSH 会话的「AI 编码」活动 |

**API Key**：调用 `wakapi_set_api_key` 写入（值不回显）；用 `wakapi_credential_status` 查看是否已配置（只返回脱敏状态）。

## 快速上手

```text
wakapi_health {}
wakapi_summary   { "interval": "last_7_days" }
wakapi_stats     { "range": "last_30_days" }
wakapi_projects  {}
wakapi_heartbeats { "date": "2026-11-30" }

# 写入一条心跳（time 为 epoch 秒）
wakapi_send_heartbeats { "heartbeats": { "entity": "C:\\dev\\x.ts", "time": 1700000000 } }

# 未单列封装的任意端点
wakapi_api_request { "method": "GET", "path": "/compat/wakatime/v1/leaders" }
```

## 文档导航

| 文档 | 内容 |
| --- | --- |
| [docs/TOOLS.md](docs/TOOLS.md) | **28 个工具**完整参考（分组、参数、返回） |
| [docs/FEATURES.md](docs/FEATURES.md) | 面板、持续统计、AI 编码上报 的功能细节与限制 |
| [docs/decisions.md](docs/decisions.md) | 架构决策记录（ADR：决策/为什么/放弃什么） |
| [docs/DETAIL.zh.md](docs/DETAIL.zh.md) · [docs/DETAIL.md](docs/DETAIL.md) | 插件详情页（商店展示用，中/英） |
| [AGENTS.md](AGENTS.md) | 本仓库的 AI 协作契约与完成定义 |

## 已知限制

- `wakapi_metrics` 需实例开启 `security.expose_metrics`，否则 404。
- 非管理员账号只能查本用户数据；`{user}` 缺省为当前鉴权用户。
- `wakapi_leaders` 依赖实例排行榜配置，部分实例可能 500。
- 面板「打开官方完整界面」跳转到 `baseUrl`；Electron 下可能在本应用内打开。
- 持续统计、AI 上报的具体限制见 [docs/FEATURES.md](docs/FEATURES.md#已知限制)。

## 目录结构

```text
index.js            Host 半：Config、工具注册、/api 数据路由、凭据、统计与上报
client.js           Web 半：主区域仪表盘面板 + 左侧栏入口
cordis.patch.yml    Bundle 安装层（注入配置）
locale/en.json      展示元数据（英）
locale/zh.json      展示元数据（中）
icon.svg            插件图标
docs/               文档（工具参考、功能详解、决策、详情页、预览图）
README.md           本文（面向使用者）
AGENTS.md           AI 协作契约（面向 agent）
```

## 开发

本仓库由 AI 维护、维护者只提需求与验收，约定见 [AGENTS.md](AGENTS.md)。本 Bundle 无运行时依赖（`@deepseek-ai/*` 由 DSH 提供），无需 `pnpm install`；改动后用 `node --check index.js && node --check client.js` 自检，并用插件管理器重装验证。
