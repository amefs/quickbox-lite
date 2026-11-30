---
name: quickbox-add-app
description: 在 quickbox-lite 中接入新的应用或服务。先依据上游发布方式与仓库现有模式选择 deployment profile，再补齐生命周期、setup/CLI、仪表盘、Web 入口、测试和文档。
agent_created: true
---

# 为 quickbox-lite 接入应用

## 目标

把一个应用完整接入 quickbox-lite，使其生命周期、安装入口、仪表盘和访问方式保持一致。

接入时区分 **目标运行环境** 与 **当前执行环境**。前者以仓库代码和 CI 为准；后者只使用实际可用的能力，不把开发机路径、预装工具或已有镜像写进 skill。

## 接入模型

一个应用可能涉及以下层次，按实际需要选择，不要求每个应用都有全部层次：

1. **获取与部署**：取得上游制品并放到目标位置。
2. **生命周期**：install / remove / update，以及服务启停。
3. **配置与数据**：用户、目录、端口、凭据和应用配置。
4. **访问入口**：nginx 子路径、认证和菜单入口；无 Web 界面的服务可跳过。
5. **安装编排**：setup TUI、CLI、onekey 和配置允许列表。
6. **仪表盘元数据**：packages、commands、i18n、图标和服务定义。
7. **验证**：静态检查、测试、集成验证和目标环境端到端。

## 工作流

### 1. 先读仓库，再选母版

查找与目标应用最接近的现有实现，完整查看它的生命周期脚本、辅助脚本、setup 接线、dashboard 配置和测试。

不要只按应用类型选母版，还要比较：部署方式、是否有 Web UI、服务管理方式、配置格式、更新方式和子路径行为。

### 2. 确认 deployment profile

根据上游真实发布方式选择 profile，见 `references/deployment-profiles.md`。

当前已有的详细 profile：

- `references/profiles/native-binary.md`：官方二进制/静态制品直接部署。

如果目标应用属于其他部署方式，不要把 native-binary 模板硬套过去。先检查仓库是否已有对应模式；没有时，按 deployment profile 的统一契约补充新的 profile 文档和实现约束。

### 3. 核实上游事实

以官方 release、文档和实际制品为准，确认：

- 支持的平台与架构、资产命名和包内容；
- 启动、初始化、升级和版本查询方式；
- 配置文件位置及关键字段；
- 是否支持子路径部署；
- 初始化或管理命令是否输出密码、token 等敏感信息。

能在兼容环境运行上游程序时，可用 `--help`、子命令帮助和一次最小启动做验证；不能运行时，不据此猜测参数或配置。

### 4. 实现生命周期

按选定 profile 实现获取、安装、卸载和更新。

遵循仓库已有包脚本结构与 lint 约束。关键操作失败必须返回非零状态，不能在服务未启动、配置未生效时仍标记安装成功。

涉及凭据时，避免把明文写入共享日志。更新默认保留用户数据与配置，除非应用自身升级要求明确需要迁移。

### 5. 处理 Web 入口

仅对有 Web UI 的应用处理 nginx 与菜单入口。

先验证应用对子路径的真实行为，再决定保留前缀还是剥离前缀。不要从其他应用照搬 rewrite。见 `references/reverse-proxy.md`。

### 6. 补齐仓库接线

按 `references/touchpoints.md` 逐文件、逐字段检查 setup、CLI、onekey、dashboard、i18n、图标、生成物、文档和测试。

以仓库当前内容为准定位键名、序号、locale 数量和菜单结构，不硬编码“当前最大编号”或固定文件数量。

### 7. 重建生成物

修改 dashboard 源码后，按仓库当前 CI、lockfile 和 package scripts 使用对应的 Node/包管理器执行 lint、test、build，并提交仓库要求跟踪的生成物。

### 8. 验证

按 `references/verification.md` 从静态检查到端到端逐层验证。

容器、VM 或目标机都可以作为集成验证载体，按当前实际可用条件选择；不能执行的层级明确记录为未验证。

## 约束

- 以仓库和上游事实为准，不从示例推导新的事实。
- deployment profile 只描述该部署方式特有的步骤；公共接线留在主 skill 和通用 reference。
- 新增 profile 时至少定义：获取、安装、配置、服务、更新、卸载、验证，以及与公共 touchpoints 的关系。
- 避免重复解释同一约束；主 skill 说明原则，reference 负责细节。

## 参考文件

- `references/deployment-profiles.md` — 部署方式选择与新增 profile 的统一契约
- `references/profiles/native-binary.md` — 原生二进制/静态制品部署细节
- `references/touchpoints.md` — package、setup/CLI、dashboard 字段、生成物、文档和测试接线清单
- `references/reverse-proxy.md` — Web 子路径反代选择与验证
- `references/verification.md` — 与执行环境解耦的分层验收流程
