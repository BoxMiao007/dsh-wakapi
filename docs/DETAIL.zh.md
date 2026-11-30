![Wakapi 仪表盘面板：今日/本周/累计编码时长、Top 语言与项目，以及近 12 个月活动图](preview.svg)

# Wakapi 编码统计

把**自建 Wakapi** 的编码统计接进 DSH：28 个 `wakapi_*` 工具、一个主区域仪表盘面板，以及持续统计与「AI 编码」上报。

## 功能

- **28 个工具**：查询汇总/统计/项目/心跳/徽章/指标/排行榜，写入心跳，配置密钥，持续统计与 AI 上报，另有兜底 `wakapi_api_request`。
- **仪表盘面板**：今日 / 本周 / 累计时长、Top 语言与项目、近 12 个月活动图。
- **持续统计**：监听指定目录，文件改动时用本机 `wakatime-cli` 上报。
- **AI 编码上报**：按对话 turn 汇总 DSH 的改动/行数/token/模型，以 `ai coding` 类别直连 Wakapi。

## 配置

安装后把配置里的 `baseUrl` 指向你的 Wakapi（不含 `/api`），再在对话里调用 `wakapi_set_api_key` 写入 API Key。

## 提示

API Key 只存 DSH credential store，不写进配置、不打印、不入库。完整用法见仓库 README 与 `docs/`。
