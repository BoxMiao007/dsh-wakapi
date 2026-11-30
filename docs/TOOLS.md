# 工具参考

本插件注册 **28 个 `wakapi_*` 工具**。全部请求走 `baseUrl + /api`，使用 `Authorization: Basic <api_key>` 鉴权（Key 来自 DSH credential store）。

通用约定：

- **时间区间 `interval` / `range`** 取 Wakapi 支持的值：`today`、`yesterday`、`day`、`24_hours`、`last_24_hours`、`last_day`、`week`、`last_week`、`month`、`last_month`、`year`、`7_days`、`last_7_days`、`14_days`、`last_14_days`、`30_days`、`last_30_days`、`6_months`、`last_6_months`、`12_months`、`last_12_months`、`last_year`、`any`、`all_time`。
- **实体过滤**（标注「可过滤」的工具支持）：`project`、`language`、`editor`、`operating_system`、`machine`、`label`、`branch`、`category`。
- **`user`**：用户 id 或 `current`，缺省为当前鉴权用户。
- **返回**：原生 SVG/文本端点返回原始文本；其余返回 JSON 字符串（`textResult`）。

## 查询与统计（17）

| 工具 | 端点 | 说明 | 主要参数 |
| --- | --- | --- | --- |
| `wakapi_health` | `GET /health` | 健康检查（app/db），无需 API Key | — |
| `wakapi_summary` | `GET /summary` | 当前用户编码汇总（分类 `{key,total}`） | `interval` / `from`+`to`、`recompute`、可过滤 |
| `wakapi_badge` | `GET /badge/{user}/…` | 原生 SVG 徽章 | `user`、`interval`、`filter`(如 `language:go`)、`label`、`color` |
| `wakapi_shields_badge` | `GET /compat/shields/v1/{user}/…` | Shields.io 兼容徽章 JSON | `user`、`interval`、`filter`、`label`、`color` |
| `wakapi_activity_chart` | `GET /activity/chart/{user}.svg` | 近 12 个月活动 SVG | `user`、`dark`、`noattr` |
| `wakapi_avatar` | `GET /avatar/{hash}.svg` | 头像 SVG | `hash`（必填） |
| `wakapi_metrics` | `GET /metrics` | Prometheus 指标文本 | — |
| `wakapi_user` | `GET /compat/wakatime/v1/users/{user}` | WakaTime 兼容用户信息 | `user` |
| `wakapi_summaries` | `GET …/users/{user}/summaries` | 逐日汇总 | `user`、`range` / `start`+`end`、`timezone`、可过滤 |
| `wakapi_stats` | `GET …/users/{user}/stats/{range}` | WakaTime 兼容统计 | `user`、`range`、可过滤 |
| `wakapi_projects` | `GET …/users/{user}/projects` | 项目列表 | `user`、`q`（前缀过滤） |
| `wakapi_project` | `GET …/users/{user}/projects/{id}` | 单个项目详情 | `user`、`id`（必填，项目名） |
| `wakapi_all_time` | `GET …/users/{user}/all_time_since_today` | 全部时间累计 | `user`、可过滤 |
| `wakapi_heartbeats` | `GET …/users/{user}/heartbeats` | 读取某日心跳 | `user`、`date`（必填，`YYYY-MM-DD`） |
| `wakapi_user_agents` | `GET …/users/{user}/user_agents` | 编辑器/系统 UA 列表 | `user` |
| `wakapi_statusbar` | `GET …/users/{user}/statusbar/{range}` | 状态栏摘要 | `user`、`range`（缺省 `today`） |
| `wakapi_leaders` | `GET …/leaders` | 排行榜 | `language`、`page`、`page_size` |

## 写入与凭据（4）

| 工具 | 端点/动作 | 说明 | 主要参数 |
| --- | --- | --- | --- |
| `wakapi_send_heartbeats` | `POST …/users/{user}/heartbeats.bulk` | 写入心跳（单个或数组）；未给 `language` 时按 `entity` 扩展名补全 | `user`、`heartbeats`（必填；每条至少 `entity` + `time` epoch 秒） |
| `wakapi_set_api_key` | 写 DSH credential store | 保存 API Key（值不回显） | `apiKey`（必填，敏感） |
| `wakapi_credential_status` | 读 credential 状态 | 是否已配置（`configured/source/writable/masked`），不返回密钥 | — |
| `wakapi_api_request` | 任意 `/api` 路径 | 兜底：对未单列封装的端点发起带鉴权请求 | `method`、`path`（必填，相对 `/api`）、`query`、`body` |

## 持续统计（4）

| 工具 | 说明 | 主要参数 |
| --- | --- | --- |
| `wakapi_tracking_start` | 开启文件监听并调用本机 `wakatime-cli` 上报；目录与开关持久化 | `paths`（绝对路径数组，可选；缺省用上次/配置目录） |
| `wakapi_tracking_stop` | 停止监听（持久化为关闭） | — |
| `wakapi_tracking_status` | 运行状态、监听目录、CLI 路径、发送计数、最近事件/错误 | — |
| `wakapi_tracking_send` | 立即用 `wakatime-cli` 发一条测试心跳 | `entity`（必填，文件绝对路径）、`write` |

## AI 编码上报（2）

| 工具 | 说明 | 主要参数 |
| --- | --- | --- |
| `wakapi_ai_status` | 上报状态：启用、已见会话数、已上报 turn 数、最近时间/错误、待重试 | — |
| `wakapi_ai_probe` | 发一条样例 `ai coding` 心跳，验证 `ai_*` 字段与投递链路 | `entity`（可选，文件绝对路径） |

## 仪表盘（1）

| 工具 | 说明 | 主要参数 |
| --- | --- | --- |
| `wakapi_dashboard` | 面板同源的聚合数据：今日/本周/累计时长、Top 语言/项目（近 30 天）、近 12 个月 | — |
