# Source build profile

适用于上游不提供适配二进制或需要自定义编译选项/依赖版本、需在目标环境从源码编译构建的应用（参考 `qbittorrent`、`deluge`、`rtorrent`、`mktorrent`）。

## Prerequisites

- 目标环境具备基础编译工具链（`build-essential`、`cmake`/`autotools`、`pkg-config` 等）及上游要求的开发库；
- 若需将编译产物打包为本地 `.deb` 便于卸载和升级，准备 `fpm` 或 `checkinstall` 并存放产物到 `/root/pool/`（参考 `deluge`、`qbittorrent`）。

## Repository mapping

典型文件：

```text
packages/package/install/installpackage-<app>
packages/package/remove/removepackage-<app>
packages/package/update/updatepackage-<app>   # 推荐；源码构建包通常需支持指定版本升级
setup/scripts/<app>.sh                        # 可选；接入安装器时透传版本与源选项
```

## Acquire

- 若需要支持多下载源（如 `/install/.cdn.lock` 或 `--with-cf` / `--with-sf` / `--with-osdn` / `--with-github`），沿用仓库既有选项命名并在 `OPT GENERATOR` 与 `_usage` 保持双向同步；
- 支持 `--version <ver>`（以及关联库版本参数，如 `--lt <ver>`）时，明确默认版本与版本格式校验，下载失败立即返回非零状态。

## Install

1. 检查并安装编译依赖与运行依赖（`APP_BASEDEPS`）；
2. 在 `/tmp` 下的隔离临时目录下载、解压并编译（合理使用 `nproc` 并行度），编译或安装失败立即终止并清理临时目录；
3. 优先通过 `fpm` / `checkinstall` 打包为 `.deb` 后用 `dpkg -i` 安装（或明确记录安装到 `/usr/local/` 的文件清单以便卸载）；
4. 按 `references/touchpoints.md` 生成配置、分配端口（如有 Web UI）、配置 `/etc/nginx/conf.d/` 与 `/etc/nginx/apps/`（接入 `qbNginxAuth`）并创建 systemd unit；
5. 启动服务并确认成功后写入 lock，清理 `/tmp` 编译残留。

## Configure

- 配置、数据与下载目录归属目标用户 `${username}:${username}`；
- 若支持通过 `setup.sh` 传入版本号（如 `--<app>-version`），同步在 `setup.sh`、`onekey.sh`、`setup/scripts/<app>.sh` 及 `tests/setup/test_arguments.py` 中透传并校验，保留含空格/特殊字符的参数引用；
- 若复用面板管理员密码，按 `references/touchpoints.md` 约定解密 `/root/.admin.info` 并同步更新 `packages/system/users/changePass`。

## Service

- 创建单用户模板 unit（`<app>@.service`，`WantedBy=multi-user.target`）或多服务 unit（如 `deluged@` + `deluge-web@`）；
- `packages.json` 中建议显式填写 `systemdUnit`，并在 `commands.json` 放行全部对应 service target；
- 若存在下载目录快捷入口（如 BT 客户端），同步检查 `setup/dashboard/ws/src/services/packages/menu.ts` 中的 `downloadEntries`。

## Update

- 常见顺序：校验目标版本 -> 停止服务 -> 重新编译并覆盖安装（或安装新 `.deb`） -> 启动服务；
- 保留用户配置、任务状态与数据目录；编译失败时不得破坏已安装二进制，且应尽量恢复原服务。

## Remove

- 停止并禁用全部关联 systemd unit，删除 unit 文件、nginx 配置与端口记录；
- 通过 `apt-get purge` / `dpkg -r` 卸载自建 `.deb`（或删除编译安装的二进制文件）及 `/root/pool/` 中不再需要的构建包；
- 按卸载文案处理用户数据与配置，移除 lock 文件。

## Verify

- 编译产物可执行且版本与指定参数一致；
- 自定义 CLI 选项（版本、CDN 源等）通过 `scripts/lint-package-scripts.py` 的 `getopt` / `_usage` 双向一致性检查；
- 升级后用户配置与数据完整保留，卸载后二进制、服务、代理和 lock 均已清理。
