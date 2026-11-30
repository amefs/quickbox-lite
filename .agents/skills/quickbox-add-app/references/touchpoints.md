# 公共接线清单

具体位置以仓库当前结构为准。先用同类应用定位，不依赖固定行号、编号、locale 数量或某个应用的命中次数。

## Package 与 setup wrapper

按 deployment profile 实现对应的生命周期文件。对于 native-binary profile，典型文件为：

```text
packages/system/auxiliary/get<app>.sh
packages/package/install/installpackage-<app>
packages/package/remove/removepackage-<app>
packages/package/update/updatepackage-<app>
setup/scripts/<app>.sh
```

检查：

- 获取脚本只负责版本、架构、制品获取和安装，不承担 dashboard/setup 接线；
- install/remove/update 的应用标识、lock、service、端口记录、配置和数据目录保持一致；
- `setup/scripts/<app>.sh` 是薄包装，正确传递 setup 的日志参数、标准输出策略和退出状态；
- 运行时生成的 service、nginx 或应用配置不要求仓库中存在同名静态模板，按实际实现核对其生成位置和清理逻辑。

## Setup 与 CLI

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
5. `getopt` long options；
6. 对应参数的 `case` 分支和 `app_list`/覆盖状态写入。

新增 checklist 项或安装阶段后，根据当前流程重新计算可见行数、顺序和进度值；不要复制其他应用的编号或百分比。

### `onekey.sh`

如果 onekey 对 setup 参数做预校验或转发，同步更新与 `setup.sh` 对应的 long option 声明。两处允许的参数集合必须保持一致。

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
- `description`、`uninstall` 使用 dashboard i18n key，不直接写某一种语言的展示文案；
- `lockfile` 与生命周期脚本实际写入和删除的安装状态一致；
- `services` 与真实 service/process 模型一致，不虚构不存在的服务；
- `username` 仅在该服务确实按用户实例运行时使用用户名占位；
- `boxonly` 按仓库语义和应用的暴露方式决定，不固定取值。

如果应用没有受 dashboard 管理的服务，按现有 schema 和同类应用决定是否省略或调整 `services`，不要为了套模板创建伪 service。

### `setup/dashboard/ws/config/commands.json`

Dashboard 执行受命令白名单限制。根据应用实际功能检查相关命令的 `targets`：

- `systemctl.targets`：允许 dashboard 管理的真实 service target；
- `installpackage.targets`：允许安装的 package 标识；
- `removepackage.targets`：允许卸载的 package 标识；
- 其他命令组仅在应用确实需要时增加对应 target。

模板实例服务通常需要形成 `<service>@$username$` 之类的 target；非模板服务使用真实 unit 名。具体格式以仓库现有 command template 和实际 service 定义为准。

不要只注册 package 而漏掉命令白名单，否则 dashboard 可能能显示应用但无法安装、卸载或启停服务。

### `setup/dashboard/ws/src/services/packages/menu.ts`

仅有 Web UI 且需要 dashboard 快捷入口的应用才加入菜单。典型形态：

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

key 必须与 `packages.json` 引用一致。以当前 locale 目录为准，不硬编码语言数量或文件名集合。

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

## 文档与测试

检查：

- `README.md` / `README_zh.md` 中的可选应用或能力说明；
- `CHANGELOG.md`；
- `tests/setup/` 中与 wrapper、CLI、配置允许列表相关的测试；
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
