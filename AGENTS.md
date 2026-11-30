# Agent 开发约定

本文件是本仓库 AI agent 的工作契约:维护者不写代码、只提需求与验收,实现、验证、文档、提交均由 agent 完成。用户全局规则继续生效,本文件只写项目特有约定,冲突时以本文件为准。

## 项目是什么

一个 DeepSeek Harness(DSH)插件 Bundle「dsh-wakapi」:把自建 Wakapi 的编码统计接入 DSH,提供约 21 个 `wakapi_*` 工具(查询与写入心跳、徽章、指标、排行榜等)和一个主区域 Wakapi 仪表盘面板;API Key 存 credential store,不落配置。

## 协作模式

- 用户的话按"需求与验收期望"理解,不是技术指令;技术选型、实现、文件组织由 agent 定。
- 方案不唯一且影响后续走向时,给 2~3 个带取舍的选项让用户选;能安全推断的直接做并说明取舍。
- 不问只有程序员才能答的判断题;必须拍板时一次问清并附默认建议。

## 完成定义(每次交付前核对)

1. 验证门通过:
   - 语法检查:`node --check index.js; node --check client.js`
   - 清单校验:确保 `package.json`、`cordis.patch.yml` 为合法 JSON/YAML。
2. 功能跑通:用 `plugin_manager install_bundle` 安装到本机 DSH,确认 `application: applied`,再用 `cordis_inspect_query` 核对工具/Config/面板 Slot 已注册;对实例实跑核心端点。有界面或输出变化,附运行结果。
3. 交付说明讲给不写代码的人:做了什么、怎么看到结果、有什么限制;没完成或没把握的直说。

## 前端调试不干扰用户

前端调试一律后台化、非侵入:headless 浏览器、脚本/日志验证、dev server 后台。不自动开窗口、不抢焦点、不改剪贴板、不弹通知、不模拟键鼠;需要可视化先给截图/日志,确需另开浏览器用独立 profile 并先告知。

## 提交与推送

- 仓库既有约定优先。
- 完成并验证后**不自动 git commit**;用户说"提交"才提交。提交信息用 Conventional Commits(中文正文),写清做了什么、为什么。
- 不自动推送;用户明确说"推"才 `git push origin`。
- 敏感内容不入库,凭据产物先写进 `.gitignore`;API Key 不进仓库、不进日志。

## 版本与发布

- 只在用户明确要发版时改版本号;遵循 SemVer 2.0.0,标签 `vX.Y.Z`。
- 发布闸门:改版本号、建本地 annotated tag 后**停下等用户批准**,批准后才推 tag、建 Release。
- 版本号载体:`package.json` 的 `version` 字段(唯一来源)。

## 知识沉淀

- 依赖安装命令:本 bundle 无运行时依赖(`@deepseek-ai/*` 由 DSH 安装提供),无需 pnpm install。
- 持续统计依赖本机 `wakatime-cli`(`~/.wakatime/wakatime-cli.exe`,v2.28.4);调用时用 `--key` 传参、不落盘;清单与用法见 README。
- 重大技术决策在 `docs/decisions.md` 记一行:日期、决策、为什么、放弃什么。
- README 面向用户维护:项目是什么、怎么安装、怎么用,保持非程序员能看懂。
