# Agent 开发约定

本文件是本仓库 AI agent 的工作契约：维护者不写代码、只提需求与验收，实现、验证、文档、提交均由 agent 完成。用户全局规则继续生效，本文件只写项目特有约定，冲突时以本文件为准。

## 项目是什么

一个 DeepSeek Harness（DSH）插件 Bundle「dsh-wakapi」：把自建 Wakapi 的编码统计接入 DSH。

- **28 个 `wakapi_*` 工具**：查询统计/项目/心跳/徽章/指标/排行榜、写入心跳、配置密钥、持续统计、AI 上报、兜底请求。
- **仪表盘面板**：主区域展示今日/本周/累计、Top 语言与项目、近 12 个月活动。
- **持续统计**：监听目录，文件改动时用本机 `wakatime-cli` 上报。
- **AI 编码上报**：按对话 turn 汇总 DSH 的改动/行数/token/模型，以 `ai coding` 直连 Wakapi。

API Key 只存 DSH credential store，不落配置、不进日志。

## 文档结构（单一职责，避免重复）

| 位置 | 面向 | 职责 |
| --- | --- | --- |
| `README.md` | 使用者 | 是什么、安装、配置、快速上手、文档导航、目录结构 |
| `docs/TOOLS.md` | 使用者 | 28 个工具的完整参考（分组、参数、返回） |
| `docs/FEATURES.md` | 使用者 | 面板、持续统计、AI 上报的功能细节与限制 |
| `docs/decisions.md` | 维护者/agent | 架构决策记录（决策/为什么/放弃什么） |
| `docs/DETAIL.md`、`docs/DETAIL.zh.md` | 商店展示 | 插件详情页（中/英，含 `preview.svg`） |
| `AGENTS.md` | agent | 本协作契约与完成定义 |

规则：一处信息只在一处维护；README 作入口与导航，工具细节放 `TOOLS.md`，行为/限制放 `FEATURES.md`，决策放 `decisions.md`。工具、配置或行为变化时**同步更新对应文档**。

## 协作模式

- 用户的话按"需求与验收期望"理解，不是技术指令；技术选型、实现、文件组织由 agent 定。
- 方案不唯一且影响后续走向时，给 2~3 个带取舍的选项让用户选；能安全推断的直接做并说明取舍。
- 不问只有程序员才能答的判断题；必须拍板时一次问清并附默认建议。

## 完成定义（每次交付前核对）

1. 验证门通过：
   - 语法检查：`node --check index.js; node --check client.js`
   - 清单校验：确保 `package.json`、`cordis.patch.yml` 为合法 JSON/YAML。
2. 功能跑通：用 `plugin_manager install_bundle` 安装到本机 DSH，确认 `application: applied`，再用 `cordis_inspect_query` 核对工具/Config/面板 Slot 已注册；对实例实跑核心端点。有界面或输出变化，附运行结果。
3. 文档同步：相关 README / `docs/TOOLS.md` / `docs/FEATURES.md` / `docs/decisions.md` 已按变更更新。
4. 交付说明讲给不写代码的人：做了什么、怎么看到结果、有什么限制；没完成或没把握的直说。

## 前端调试不干扰用户

前端调试一律后台化、非侵入：headless 浏览器、脚本/日志验证、dev server 后台。不自动开窗口、不抢焦点、不改剪贴板、不弹通知、不模拟键鼠；需要可视化先给截图/日志，确需另开浏览器用独立 profile 并先告知。

## 提交与推送

- 仓库既有约定优先。
- 完成并验证后**不自动 git commit**；用户说"提交"才提交。提交信息用 Conventional Commits（中文正文），写清做了什么、为什么。
- 不自动推送；用户明确说"推"才 `git push origin`。
- 敏感内容不入库，凭据产物先写进 `.gitignore`；API Key 不进仓库、不进日志。

## 版本与发布

- 只在用户明确要发版时改版本号；遵循 SemVer 2.0.0，标签 `vX.Y.Z`。
- 发布闸门：改版本号、建本地 annotated tag 后**停下等用户批准**，批准后才推 tag、建 Release。
- 版本号载体：`package.json` 的 `version` 字段（唯一来源）。

## 知识沉淀

- 依赖安装：本 bundle 无运行时依赖（`@deepseek-ai/*` 由 DSH 安装提供），无需 `pnpm install`。
- 持续统计依赖本机 `wakatime-cli`（`~/.wakatime/wakatime-cli.exe`，v2.28.4）；调用用 `--key` 传参、不落盘，并加 `--sync-ai-disabled`；详见 `docs/FEATURES.md`。
- 重大技术决策在 `docs/decisions.md` 记一行：日期、决策、为什么、放弃什么。
- `README.md` 与 `docs/` 面向用户，保持非程序员能看懂。
