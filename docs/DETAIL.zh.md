![Wakapi 仪表盘面板：今日/本周/累计编码时长、Top 语言与项目，以及近 12 个月活动图](preview.svg)

# Wakapi 编码统计

把**自建 Wakapi** 接进 DSH:主区域仪表盘读取数据,并把本机文件改动自动上报上去。

## 功能

- **仪表盘面板（读取）**:今日 / 本周 / 累计时长、Top 语言与项目、近 12 个月活动图。
- **AI 编码上报（自动）**:按 DSH 对话 turn 自动上报改动/行数/token/模型,**无需指定目录**。
- **文件监听（可选）**:监听配置的目录,文件改动时用本机 `wakatime-cli` 上报。

## 配置

把 `baseUrl` 指向你的 Wakapi(不含 `/api`)，API Key 存 DSH credential store（引用名 `WAKAPI_API_KEY`），在 `trackingPaths` 填要监听的目录。

## 提示

不含 AI 工具。API Key 不写进配置、不打印、不入库。完整用法见仓库 README 与 `docs/`。
