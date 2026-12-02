# 公共接线清单

具体位置以仓库当前结构为准。先用同类应用定位，不依赖固定行号、编号、locale 数量或某个应用的命中次数。

## Package 脚本框架与文件规范

编写 `packages/package/{install,remove,update}/*` 前，先阅读 `packages/package/README.md` 与 `packages/package/templates/{install,remove,update}.sh.template`。`scripts/lint-package-scripts.py` 会强制校验：

- 固定头字段顺序（`GitHub` -> `Author` -> `Maintainer` -> `Current version` -> `Original Repo` -> `Credits to`）与 `# SPDX-License-Identifier: GPL-3.0-or-later`；
- 精确的 80 个 `#` 分节横幅与章节顺序（`CORE VARIABLE` -> `HELP FUNCTIONS` -> `APP VARIABLE` -> `SCRIPT FUNCTIONS` -> `{INSTALL,REMOVE,UPDATE} FUNCTIONS` -> `OPT GENERATOR` -> `MAIN PROCESS`）；
- 多行 `function name() {` 语法、`_lockCheck`/`_setLock`/`_lockCleanup` 锁流程、以及 GNU `getopt` 与 `_usage` 的双向同步。

`scripts/lint-repo-files.py` 强制要求：以 `#!` 开头的 tracked 文件权限必须为 `100755`，其余 tracked 文件必须为 `100644`，且统一使用 LF 换行。

`packages/system/box` 会自动发现 `packages/package/{install,remove,update}/{install,remove,update}package-<app>`（排除 `Template`、`lecert`、`denyhosts`、`fail2ban` 等特例），因此新增包脚本后通常无需再手动注册 `box install` / `box remove` / `box update`。注意：`box` 使用 `cut -d "-" -f 2-3` 解析包名，因此应用标识 `<app>` **最多包含 1 个连字符 `-`**（如 `filebrowser-ee` 合法，但 `a-b-c` 会被截断）。

## 跨 Profile 公共约定

以下约定适用于所有需要对应能力的 profile：

- **单用户模型**：主用户统一从 `/root/.admin.info` 的第一个字段读取（`cut -d: -f1 /root/.admin.info`），不要照抄旧脚本中遍历 `/root/.qbuser/` 的历史多用户循环。
- **端口分配**：需要监听本地端口的 Web 应用按 50 端口步长选择未被其他脚本占用的区间（先执行 `grep -rn 'APP_WEB_PORT_LOW' packages/package/install/` 确认空闲段，例如 `15501–15550` 或 `15601+`），检查端口未处于 `LISTEN` 且未与其他 `.port` 记录冲突后写入 `/install/${username}.<app>.port`，并在卸载时删除。
- **复用面板管理员凭据**：解密 `/root/.admin.info` 第二个字段时：
  1. 沿用仓库现有的 `openssl enc -aes-128-ecb -pbkdf2 -a -d -pass "pass:${passphrase}" -nosalt` 参数（口令文件 `/root/.ssh/local_user`），不改动算法与选项；
  2. 用 `printf '%s\n'` 或 `echo` 将密文送入 openssl，保留结尾换行（不要用 `printf '%s'`，否则会解密为空或报 `wrong final block length`）；
  3. 集成验证时自造凭据需按 `setup.sh` 格式生成：128 位十六进制口令、`printf '%s\n'` 加密、口令文件带结尾换行；
  4. 同步更新 `packages/system/users/changePass`，确保 `box set passwd` 能联动修改该应用密码。

## Package 与 setup wrapper

按选定 deployment profile 实现对应的生命周期文件。`get<app>.sh`、`updatepackage-<app>` 与 `setup/scripts/<app>.sh` 均为按需提供，并非所有应用都需要全部文件。

检查：

- 获取脚本（若拆分）只负责版本、架构、制品获取和安装，不承担 dashboard/setup 接线；
- install/remove/update 的应用标识、lock（`/.<app>.lock` 或 `/.$username$.<app>.lock`）、service、端口记录、配置和数据目录保持一致；
- `setup/scripts/<app>.sh`（若接入安装器）是薄包装，正确传递 setup 的日志参数、标准输出策略和退出状态；
- 运行时生成的 service、nginx 或应用配置不要求仓库中存在同名静态模板，按实际实现核对其生成位置和清理逻辑。

## Setup 与 CLI（仅当应用加入安装器 TUI/CLI 时）

仓库中多数应用仅通过 `box install <app>` 和 Dashboard PMC 管理，不接入 `setup.sh`。仅当应用需要出现在交互式安装器或 `--with-<app>` CLI 中时，才修改以下文件：

### `setup/lang/`

为当前存在的语言文件补充实际需要的：

- TUI 应用选择项；
- 安装进度或状态文案。

沿用仓库当前 key 命名和排序。不要从旧应用复制固定序号；新增后重新检查 key 是否重复、引用是否完整。

### `setup.sh`

根据应用是否进入主安装流程，逐项检查：

1. TUI checklist 中的应用选择项；
2. 安装执行块及成功、失败、跳过状态；
3. `--help` 中的应用列表或选项说明；
4. 配置文件允许的 package/application 列表；
5. `getopt` long options（包括 `--with-<app>` 开关及按需的版本/配置参数，如 `--<app>-version:`）；
6. 对应参数的 `case` 分支、`app_list`/覆盖状态写入及参数校验。

新增 checklist 项或安装阶段后，根据当前流程重新计算可见行数、顺序和进度值；不要复制其他应用的编号或百分比。

### `onekey.sh`

如果 onekey 对 setup 参数做预校验或转发，同步更新与 `setup.sh` 对应的 long option 声明。两处允许的参数集合必须保持一致。修改后同步检查 `tests/setup/test_arguments.py`、`tests/setup/test_config.py` 与 `tests/setup/test_config_semantics.py`。

## Dashboard

Dashboard 接入分为 **package 元数据、命令白名单、Web 菜单、i18n、图标、生成物**。按应用实际能力选择需要的部分。

### `setup/dashboard/ws/config/packages.json`

为应用注册 dashboard package 元数据。字段以仓库当前 schema 和同类应用为准，重点核对：

```json
{
  "package": "<app>",
  "name": "<display-name>",
  "description": "<DESCRIPTION_I18N_KEY>",
  "lockfile": "<lock-path>",
  "uninstall": "<UNINSTALL_I18N_KEY>",
  "boxonly": false,
  "services": {
    "<service-key>": {
      "process": "<process-name>",
      "name": "<display-name>",
      "username": "$username$"
    }
  }
}
```

以上只是字段形态示例，不代表所有字段或值都固定。具体要求：

- `package` 与 install/remove/update、CLI 和菜单使用的应用标识一致；
- `description`、`uninstall`（或 `boxonly: true` 时的 `install`）使用 dashboard i18n key，不直接写某一种语言的展示文案；
- `lockfile` 与生命周期脚本实际写入和删除的安装状态一致（全局锁 `/install/.<app>.lock` 或按用户锁 `/install/.$username$.<app>.lock`）；
- `services` 与真实 service/process 模型一致（支持单服务、多服务对象如 `deluge`，或 PHP/无服务应用省略 `services`），不虚构不存在的服务；
- `systemdUnit` **决定 Dashboard 的状态采集分支**（见 `setup/dashboard/ws/src/services/service/state.ts`）：设置 `systemdUnit` 时，Dashboard 通过 `systemctl show` 检查 unit 的 `ActiveState` 并忽略 `process`；未设置时才通过 `ps` 匹配 `process` 与 `username`。对于容器、`Type=oneshot`、解释器运行（Python/Node）或同名多用途二进制（如 `rclone`）服务，**优先显式设置 `systemdUnit`**（此时可省略 `process`）；
- `isServiceEnabled`（见 `setup/dashboard/ws/src/services/packages/panels.ts`）通过检查 `/etc/systemd/system/multi-user.target.wants/<service-key>@<username>.service` 或 `<service-key>.service` 判断开机自启，因此 `services.<key>` 必须与真实 systemd unit 前缀一致，且 unit 必须声明 `WantedBy=multi-user.target`；
- `username` 按真实运行用户填写（如 `"$username$"`、`"root"`、`"plex"`、`"emby"`、`"jellyfin"`）；
- `boxonly`、`skip`、`params`、`tooltips`、`tooltipIcon` 按仓库 `info.ts` / `pmc.ts` 语义和同类应用决定，不固定取值。

如果应用没有受 dashboard 管理的服务，按现有 schema 和同类应用省略 `services`，不要为了套模板创建伪 service。

### `setup/dashboard/ws/config/commands.json`

Dashboard 执行受命令白名单限制。根据应用实际功能检查相关命令的 `targets`：

- `systemctl.targets`：允许 dashboard 管理的真实 service target；
- `installpackage.targets`：允许安装的 package 标识；
- `removepackage.targets`：允许卸载的 package 标识；
- 其他命令组仅在应用确实需要时增加对应 target。

模板实例服务通常需要形成 `<service>@$username$` 之类的 target；非模板服务使用真实 unit 名。具体格式以仓库现有 command template 和实际 service 定义为准。

不要只注册 package 而漏掉命令白名单，否则 dashboard 可能能显示应用但无法安装、卸载或启停服务。`setup/dashboard/ws/tests/handlers/utils/command.spec.ts` 会自动断言 `packages.json` 中的每个 service key 在 `commands.json` 均有对应 `systemctl` target。

### `setup/dashboard/ws/src/services/packages/menu.ts`

仅有 Web UI 且需要 dashboard 快捷入口的应用才加入菜单（另可按需配置 `downloadEntries` 供下载目录快捷入口）。典型形态：

```ts
{
  package: "<app>",
  name: "<display-name>",
  url: "<external-path>",
  logo: "img/brands/<app>.png"
}
```

检查：

- `package` 与 `packages.json` 一致；
- `url` 与实际 nginx/应用 base path 一致；
- 不假设 URL 一定是 `/<app>/`；
- 无 Web UI 或无需 dashboard 入口的应用不要添加菜单项。

### `setup/dashboard/web/src/i18n/locales/`

为仓库当前存在的全部 locale 补齐本次新增 key，通常至少包括：

- package description；
- uninstall confirmation。

key 必须与 `packages.json` 引用一致。以当前 locale 目录为准，不硬编码语言数量或文件名集合。`setup/dashboard/ws/tests/i18n.spec.ts` 会强制校验所有语言文件与基准文件的 key 集合及插值占位符完全一致。

### `setup/dashboard/web/public/img/brands/`

需要菜单入口时加入品牌图标。遵循仓库当前格式、尺寸和透明背景等约定。

只规定产物要求，不假设开发环境存在某个图片处理命令；使用当前可用工具生成或校验即可。

## Dashboard 生成物

先修改 source/config，再使用仓库当前 package scripts 重建。不要直接编辑生成物来代替源文件修改。

常见关系为：

```text
setup/dashboard/ws/config/packages.json
setup/dashboard/ws/config/commands.json
setup/dashboard/ws/src/services/packages/menu.ts
        ↓ build
setup/dashboard/ws/dist/...
```

以及：

```text
setup/dashboard/web/src/i18n/locales/*
setup/dashboard/web/public/img/brands/*
        ↓ build
setup/dashboard/web/dist/...
```

具体生成文件名、是否纳入版本控制以及 build 命令，以仓库当前 package scripts、CI 和版本控制状态为准。修改后检查生成物是否包含新 package、命令白名单、菜单、翻译和静态资源。

## 系统联动与升级迁移（按需）

- `packages/system/users/changePass`：若应用在安装时复用了面板管理员密码或维护独立用户口令，需同步在 `changePass` 中补充密码更新逻辑；
- `packages/system/update/fixes/*.sh`：若新应用的接入或修复依赖升级既有安装环境中的系统/代理配置，通过编号迁移脚本在 `box update quickbox` 时幂等执行。

## 文档与测试

检查：

- `README.md` / `README_zh.md` 中的可选应用或能力说明；
- `CHANGELOG.md`；
- `tests/setup/` 中与 wrapper、CLI、配置允许列表相关的测试，以及改动系统脚本时的 `tests/operations/`；
- `setup/dashboard/ws/mock/data/profiles.ts`：如需在本地 mock 开发模式或 Playwright `e2e/` 中展示新应用，按需补充对应 fixture；
- package script lint、shell syntax、dashboard lint/test/build；
- 同类应用已有而新应用也适用的集成测试或生成物检查。

只增加与实际行为对应的测试，不为了匹配某个既有应用机械复制用例。

## 收尾检查

用应用标识搜索整个仓库，确认不存在漏接或命名不一致：

```bash
grep -RIn --exclude-dir=node_modules --exclude-dir=.git '<app>' .
```

重点核对同一个概念在各层的一致性：

```text
package identifier
CLI --with-* option
setup app_list entry
lock file
service key / unit / process
commands whitelist target
nginx/base path
menu package/url
brand asset
package description/uninstall i18n keys
install/remove/update/get script names
```

搜索用于发现遗漏，不把某个既有应用的命中次数当作正确性标准。
