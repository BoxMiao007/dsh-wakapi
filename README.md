<!-- vibe-coding-declaration:begin -->
> [!IMPORTANT]
> 本仓库由 AI 开发与维护，所有代码变更均由 AI 执行。
<!-- vibe-coding-declaration:end -->

# dsh-wakapi

一个 DeepSeek Harness(DSH)插件 Bundle:把**自建 Wakapi**的编码统计能力接进 DSH,既能作为一组 `wakapi_*` 工具供 AI 查询/写入,也在 DSH 主区域提供一个 Wakapi 仪表盘面板。

## 功能

- **工具(约 21 个)**:覆盖 Wakapi 原生与 WakaTime 兼容层的主要端点,并提供兜底请求工具。
  - 原生:`wakapi_health`、`wakapi_summary`、`wakapi_badge`、`wakapi_shields_badge`、`wakapi_activity_chart`、`wakapi_avatar`、`wakapi_metrics`
  - WakaTime 兼容:`wakapi_user`、`wakapi_summaries`、`wakapi_stats`、`wakapi_projects`、`wakapi_project`、`wakapi_all_time`、`wakapi_heartbeats`、`wakapi_user_agents`、`wakapi_statusbar`、`wakapi_leaders`
  - 写入与运维:`wakapi_send_heartbeats`、`wakapi_set_api_key`、`wakapi_credential_status`、`wakapi_api_request`
  - 持续统计:`wakapi_tracking_start`、`wakapi_tracking_stop`、`wakapi_tracking_status`、`wakapi_tracking_send`
  - AI 编码上报:`wakapi_ai_status`、`wakapi_ai_probe`
- **仪表盘面板**:左侧栏出现「Wakapi」图标,点开在主区域显示:今日 / 本周 / 累计编码时长、Top 语言与项目、近 12 个月活动图;含「打开官方完整界面」按钮;每 30 秒自动刷新,也可手动刷新。
- **持续统计(wakatime-cli)**:开启后由插件监听指定目录,文件改动时调用本机 `wakatime-cli` 上报心跳(语言/项目识别、离线缓冲、限速同步由 CLI 负责)。默认因无目录而闲置,首次用 `wakapi_tracking_start` 指定目录后会持久化,之后随 DSH 启动自动恢复。
- **AI 编码上报(DSH 会话)**:参照 WakaTime 的 `claude-code-wakatime`/`opencode-wakatime` 范式,按每个对话 turn 汇总 DSH Agent 的**文件改动、增删行(`ai_line_changes`)、输入/输出/缓存 token、提示词字符数、模型、会话**,以 `category = ai coding` 直连 Wakapi 心跳接口上报(默认开启)。

## 安装

在本机 DSH 中通过插件管理器安装本仓库目录(它是本地 bundle,源码即安装源)。安装后:

1. 在左侧栏点击「Wakapi」图标打开仪表盘;
2. 首次使用先配置 API Key(见下)。

## 配置

- `baseUrl`:Wakapi 服务器根地址(不含 `/api`),默认 `http://localhost:3000`;本机安装已设为 `http://192.168.1.4:3000`。
- `apiKeyRef`:存放 API Key 的 credential 引用名,默认 `WAKAPI_API_KEY`。
- `timeoutMs`:单次请求超时毫秒数,默认 `15000`。
- `enablePanel`:是否启用仪表盘面板与数据路由,默认 `true`。
- `autoStart`:DSH 启动时若已持久化监听目录则自动恢复持续统计,默认 `true`。
- `trackingPaths`:持续统计默认监听目录(多个绝对路径用分号/换行分隔),默认空。
- `wakatimeCliPath`:wakatime-cli 路径;留空则自动探测 `~/.wakatime` 或 PATH。
- `heartbeatRateLimitSeconds`:心跳同步到 API 的最小间隔秒数(其余进入 CLI 离线库),默认 `120`。
- `aiReportEnabled`:是否上报 DSH 会话的「AI 编码」活动,默认 `true`。

**API Key 只存放在 DSH credential store,不写进配置、不打印。** 在对话里调用 `wakapi_set_api_key` 写入即可;可用 `wakapi_credential_status` 查看是否已配置(不返回密钥)。

## 使用示例

```
wakapi_summary { "interval": "last_7_days" }
wakapi_stats   { "range": "last_30_days" }
wakapi_projects {}
wakapi_heartbeats { "date": "2026-11-30" }
wakapi_send_heartbeats { "heartbeats": { "entity": "C:\\dev\\x.ts", "time": 1700000000, "language": "typescript" } }
wakapi_api_request { "method": "GET", "path": "/compat/wakatime/v1/leaders" }
```

## 持续统计(wakatime-cli)

插件内置一个文件监听器,把编码活动交给本机 `wakatime-cli` 上报(复用其语言/项目识别、离线缓冲、限速同步):

```
wakapi_tracking_start { "paths": ["D:\\dev\\github\\myproj"] }   # 开启并持久化
wakapi_tracking_status {}                                         # 查看运行状态/发送计数
wakapi_tracking_stop {}                                           # 停止(持久化为关闭)
wakapi_tracking_send { "entity": "D:\\dev\\github\\myproj\\a.ts" } # 立即发一条测试心跳
```

首次 `start` 指定目录后,目录与开关写入 `~/.dsh/dsh-wakapi/tracking.json`(非敏感);之后 DSH 启动时 `autoStart` 会自动恢复。只跟踪常见代码/文本扩展名,自动忽略 `.git`、`node_modules`、`dist` 等。

## AI 编码上报(DSH 会话)

默认开启。插件订阅 DSH 的会话事件,在每个 turn 结束时汇总本轮:`workspaceChanges` 的改动文件与增删行、`assistant` 消息的 token 用量、真实用户提示词字符数(只计长度、不存文本)、模型与 session,然后以 `category="ai coding"` 直接把心跳 POST 到 Wakapi(心跳接口接受 `ai_*` 字段;`wakatime-cli --extra-heartbeats` 的输入结构不接受这些字段,故此处直连)。

```
wakapi_ai_status {}                       # 查看已上报 turn 数/最近错误/待重试
wakapi_ai_probe { "entity": "D:\\x\\a.ts" } # 发一条样例 ai 心跳验证投递与字段
```

仅统计 DSH 顶层会话(跳过 subagent);`ai_line_changes` 取该文件 `added - deleted`(有符号)。无文件改动的纯对话轮,其 token/提示词长度会归到本会话最近改过的一个真实文件;若本会话尚未改动任何文件,则该轮不上报(不产生合成文件实体)。与编辑器插件/其它 AI 工具的统计可能存在少量重叠(不同 `ai_session`)。心跳请求带 WakaTime 风格 `User-Agent` 与 `X-Machine-Name`,因此 Wakapi 能识别操作系统(如 `Windows`)、编辑器(`dsh-wakapi`)与机器名(主机名)。

## 已知限制

- `wakapi_metrics` 需要实例开启 `security.expose_metrics`,否则返回 404。
- 非管理员账号只能查询本用户数据;`{user}` 参数缺省为当前鉴权用户。
- `wakapi_leaders` 依赖实例排行榜配置,部分实例可能返回 500。
- 面板「打开官方完整界面」跳转到配置的 `baseUrl`;Electron 环境下可能在本应用内打开而非系统浏览器。
- 面板视觉最终需你在 GUI 中点开确认。
- **持续统计**依赖本机 `wakatime-cli`(已探测 `~/.wakatime/wakatime-cli.exe`,v2.28.4);只跟踪常见代码/文本扩展名;API Key 以 `--key` 传给 CLI 子进程(不写文件/日志,但同一用户进程可见);默认每 `120s` 才向 API 同步一次(其余进 CLI 离线库);已用 `--sync-ai-disabled` 关闭 CLI 的 AI 日志扫描(否则每次会扫描本机 Pi/Zed 等日志,导致 40s+ 卡顿);不会传 `--project-folder`;对 CLI 派生做了限流(≤1 次/5s、同文件去重、队列上限),避免海量文件变更时进程风暴;会复用并上传 `~/.wakatime` 离线库中已有的心跳。
- **AI 编码上报**按 turn 汇总、直连 Wakapi:`ai_line_changes` 取文件增删行差;token 取 `assistant` 消息 `usage` 求和(不含失败且无消息的重试);插件中途加载时当前 turn 可能漏采、下一 turn 起正常;失败心跳在内存队列每 60s 重试(进程退出会丢未发批次)。

## 目录结构

- `index.js` — Host 半:工具注册、`/api` 数据路由、Config、凭据读取
- `client.js` — Web 半:主区域面板 + 左侧栏入口
- `cordis.patch.yml` — bundle 安装层
- `locale/en.json`、`locale/zh.json` — 展示元数据(中英)
- `icon.svg`、`docs/` — 图标、详情文档与预览图
