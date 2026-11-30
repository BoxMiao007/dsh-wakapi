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
- **仪表盘面板**:左侧栏出现「Wakapi」图标,点开在主区域显示:今日 / 本周 / 累计编码时长、Top 语言与项目、近 12 个月活动图;含「打开官方完整界面」按钮;每 30 秒自动刷新,也可手动刷新。

## 安装

在本机 DSH 中通过插件管理器安装本仓库目录(它是本地 bundle,源码即安装源)。安装后:

1. 在左侧栏点击「Wakapi」图标打开仪表盘;
2. 首次使用先配置 API Key(见下)。

## 配置

- `baseUrl`:Wakapi 服务器根地址(不含 `/api`),默认 `http://localhost:3000`;本机安装已设为 `http://192.168.1.4:3000`。
- `apiKeyRef`:存放 API Key 的 credential 引用名,默认 `WAKAPI_API_KEY`。
- `timeoutMs`:单次请求超时毫秒数,默认 `15000`。
- `enablePanel`:是否启用仪表盘面板与数据路由,默认 `true`。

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

## 已知限制

- `wakapi_metrics` 需要实例开启 `security.expose_metrics`,否则返回 404。
- 非管理员账号只能查询本用户数据;`{user}` 参数缺省为当前鉴权用户。
- `wakapi_leaders` 依赖实例排行榜配置,部分实例可能返回 500。
- 面板「打开官方完整界面」跳转到配置的 `baseUrl`;Electron 环境下可能在本应用内打开而非系统浏览器。
- 面板视觉最终需你在 GUI 中点开确认。

## 目录结构

- `index.js` — Host 半:工具注册、`/api` 数据路由、Config、凭据读取
- `client.js` — Web 半:主区域面板 + 左侧栏入口
- `cordis.patch.yml` — bundle 安装层
- `locale/en.json`、`locale/zh.json` — 展示元数据(中英)
- `icon.svg`、`docs/` — 图标、详情文档与预览图
