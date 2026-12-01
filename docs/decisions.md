# 决策记录

格式:日期 · 决策 · 为什么 · 放弃什么。

- 2026-11-30 · 以独立仓库 `dsh-wakapi` 承载插件,不塞进 `wakapi-cn` 源码仓库 · 避免污染该 fork 的上游同步历史,契合"不改动无关仓库文件" · 放弃"与 Wakapi 源码同仓维护"。
- 2026-11-30 · Web 面板数据走 Host 注册的 `/api` 精确路由(`ctx.connection.fetch`)+ 面板相对 `fetch` · root 级 `main` 面板无 sessionId,会话命令桥接既取数受限又会把数据写进会话日志;该路由自带 owner 鉴权,密钥留 Host · 放弃"ctx.remote.commands 会话命令桥接"。
- 2026-11-30 · API Key 只存 DSH credential store,经 `wakapi_set_api_key` 写入 · 配置可同步/可展示,密钥不落配置与日志 · 放弃"把 Key 写进配置或环境变量引用"。
- 2026-11-30 · 在 package.json 声明 `peerDependencies`(`@deepseek-ai/dsh-tools`、`dsh-credentials`、`schemastery`) · linked 本地 bundle 只有声明 peer 后 Host 才会把裸 `@deepseek-ai/*` import 解析到自身安装副本,否则激活报 ERR_MODULE_NOT_FOUND · 放弃"零依赖、直接裸 import"。
- 2026-11-30 · 持续统计用 fs.watch + 本机 wakatime-cli(`--sync-ai-disabled`、`--key` 传参) · 复用 CLI 的语言/项目识别、离线缓冲与限速同步,不自研采集;关闭 AI 日志扫描因每次会扫本机 Pi/Zed 日志导致 40s+ 卡顿;目录与开关只认 Config/面板 · 放弃"插件直接 POST 自研采集"与"只靠 --sync 离线库"。
- 2026-11-30 · DSH「AI 编码」上报参照 WakaTime 的 claude-code/opencode 范式,按 turn 汇总后**直连 Wakapi POST 心跳** · `wakatime-cli --extra-heartbeats` 的输入结构不接受 `ai_model`/`ai_session`/token/`ai_prompt_length`,而这些是官方 AI 心跳的关键字段;Wakapi 心跳模型本身接受 `ai_*`,故直连 · 放弃"经 CLI extra-heartbeats 投递 AI 心跳"(会丢 token/模型)。
- 2026-11-30 · 纯对话轮(无文件改动)的 token 归到**本会话最近改过的真实文件**;本会话尚无改动文件则**跳过** · 心跳必须有 entity,早期用合成 `.dsh-ai-session` 会污染文件维度、项目记成会话目录、语言记 Text;改为复用真实文件既保留 token 又不产生假实体 · 放弃"合成实体兜底"与"纯对话轮完全不上报(丢 token)"。
- 2026-11-30 · AI 上报的 turn 缓冲**持久化**到 `~/.dsh/dsh-wakapi/ai-state.json`,并在 turn 起/止各发一条锚点心跳 · 重装插件会重启 Host 丢失内存缓冲,导致该 turn 完全不上报;持久化后可续采;Wakapi 时长按相邻心跳间隔计,单点心跳为 0,故加起止锚点让 turn 墙钟时长可计 · 放弃"纯内存缓冲 + 单点心跳"。
- 2026-11-30 · 插件定位收敛为**读取(面板)+ 上报(文件监听/AI)**,28 个 `wakapi_*` 工具默认**不注册**(配置 `exposeAgentTools` 可开) · 用户只需要上报与面板读取,不需要 AI 调用工具;默认注册会污染工具列表/上下文 · 放弃"默认暴露全部端点工具"。
- 2026-11-30 · 最终产品收敛为**持续统计(文件监听上报)+ 仪表盘面板(读取)**,移除 AI 编码上报与全部 `wakapi_*` 工具 · 用户明确只需要"完整文件上报 + 面板读取",不需要 AI 对话上报、也不需要 AI 调用工具;越精简越稳 · 放弃"AI 编码上报"与"端点工具层"。
- 2026-12-01 · **恢复 AI 编码上报**(按 DSH 会话 turn 自动上报,无需目录) · 用户要的是"像 claude-code/opencode-wakatime 那样自动上报",而文件监听是通用 fs.watch、必须给目录;DSH 版自动方案就是订阅 session/event 的 AI 上报 · 放弃"只靠文件监听"作为唯一上报来源;文件监听保留为可选补充。
- 2026-12-01 · 插件面板内置「设置」,在线修改全部配置项与 API Key · Host 加 `/api/wakapi/settings`(GET 读、POST 存),保存走 DSH `configEditor.edit`(普通字段保存后插件重启生效),密钥走 `ctx.credentials.set`(credential store、不回显);免去手改配置文件 · 放弃"仅靠配置文件/插件管理器改配置"。
- 2026-12-01 · 持续统计不再读取 `~/.dsh/dsh-wakapi/tracking.json`,只认 Config/面板 · 该文件当前版本从未写回,却会覆盖 `trackingPaths` 与 `autoStart`,造成"面板设置不生效";移除状态文件优先级,恢复单一配置来源 · 放弃"用 state 文件持久化监听状态"及其与 Config 的双源优先级。

