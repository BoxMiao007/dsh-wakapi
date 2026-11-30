# 决策记录

格式:日期 · 决策 · 为什么 · 放弃什么。

- 2026-11-30 · 以独立仓库 `dsh-wakapi` 承载插件,不塞进 `wakapi-cn` 源码仓库 · 避免污染该 fork 的上游同步历史,契合"不改动无关仓库文件" · 放弃"与 Wakapi 源码同仓维护"。
- 2026-11-30 · Web 面板数据走 Host 注册的 `/api` 精确路由(`ctx.connection.fetch`)+ 面板相对 `fetch` · root 级 `main` 面板无 sessionId,会话命令桥接既取数受限又会把数据写进会话日志;该路由自带 owner 鉴权,密钥留 Host · 放弃"ctx.remote.commands 会话命令桥接"。
- 2026-11-30 · API Key 只存 DSH credential store,经 `wakapi_set_api_key` 写入 · 配置可同步/可展示,密钥不落配置与日志 · 放弃"把 Key 写进配置或环境变量引用"。
- 2026-11-30 · 在 package.json 声明 `peerDependencies`(`@deepseek-ai/dsh-tools`、`dsh-credentials`、`schemastery`) · linked 本地 bundle 只有声明 peer 后 Host 才会把裸 `@deepseek-ai/*` import 解析到自身安装副本,否则激活报 ERR_MODULE_NOT_FOUND · 放弃"零依赖、直接裸 import"。

