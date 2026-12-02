# Package manager profile

适用于通过系统包管理器（`apt` / `.deb` / 官方软件源）安装，并由 systemd 或系统服务管理的应用（如 `plex`、`jellyfin`、`emby`、`syncthing`、`fail2ban`、`docker`）。

## Prerequisites

- 目标系统为仓库支持的 Debian/Ubuntu 发行版及架构；
- 配置第三方软件源时，需具备 `curl`/`gnupg`/`ca-certificates` 等基础工具，并遵循 `/etc/apt/keyrings` 或 `/usr/share/keyrings` 密钥环约定。

## Repository mapping

典型文件：

```text
packages/package/install/installpackage-<app>
packages/package/remove/removepackage-<app>
packages/package/update/updatepackage-<app>   # 可选；多数由 apt 统一升级的包不单独提供
setup/scripts/<app>.sh                        # 可选；仅接入安装器时提供
```

包脚本的章节、函数和 `getopt` 形式以 `packages/package/README.md` 与 `scripts/lint-package-scripts.py` 为准。

## Acquire

- 官方 APT 源模式：先导入 GPG 公钥（`gpg --dearmor` 或固定 keyring 路径），再写入 `/etc/apt/sources.list.d/<app>.list` 并执行 `apt-get update`。
- 本地 `.deb` 下载模式：检查架构映射，下载到临时目录并在 `EXIT` trap 中清理，校验下载结果非空/退出码为 0。
- `apt-get` 调用统一使用 `DEBIAN_FRONTEND=noninteractive`，避免交互式提示阻塞安装。

## Install

1. 通过 `_installSystemUpdates` 的既有 dpkg 锁恢复流程（或调用 `packages/system/auxiliary/fixDpkg`）处理 dpkg/apt 锁冲突；
2. 安装软件包（`apt-get install -y` 或 `dpkg -i` + `apt-get install -f -y`）；
3. 若应用创建了独立的系统用户（如 `plex`、`jellyfin`、`emby`），将其按需加入目标用户组或配置对应目录权限，并在 `packages.json` 中如实填写该 `username`；
4. 写入应用配置、Web 代理配置（如适用）与系统服务覆盖（如 systemd drop-in）；
5. 启动并确认服务处于运行状态后再写入 `/install/.<app>.lock`。

## Configure

- 第三方软件包常自带默认服务和默认端口，修改配置前先停止服务或使用 systemd drop-in（`/etc/systemd/system/<service>.d/*.conf`）覆盖运行用户、端口或环境变量。
- 配置与数据目录归实际运行用户所有；若与 quickbox-lite 主用户共享下载目录，需确认组权限与 umask。

## Service

- 优先复用上游 `.deb` 自带的 systemd unit（如 `jellyfin.service`、`emby-server.service`、`plexmediaserver.service`），必要时通过 drop-in 调整，而不是另起冲突服务。
- `packages.json` 中的 `services.<key>`、`systemdUnit` 与 `commands.json` 的 `systemctl.targets` 必须与实际 unit 名严格一致。

## Update

- 若应用由官方 APT 源托管且随系统更新即可升级，可不单独提供 `updatepackage-<app>`；
- 若提供 `updatepackage-<app>`，通常执行 `apt-get update && apt-get install --only-upgrade -y <pkg>`（或下载新 `.deb` 覆盖安装），并重启服务确认状态，保留用户配置与数据。

## Remove

- 停止并禁用服务（`systemctl stop` / `disable`）；
- 卸载软件包（`apt-get purge -y` / `autoremove`）；
- 清理 `/etc/apt/sources.list.d/<app>.list`、对应 keyring、systemd drop-in、nginx 代理配置（`/etc/nginx/conf.d/`、`/etc/nginx/apps/`）与 `/install/.<app>.lock`；
- 是否删除应用数据目录必须与 dashboard 卸载提示文案一致。

## Verify

- 软件源或 `.deb` 架构与目标系统匹配；
- `dpkg -l` / `command -v` 确认包已安装；
- 服务状态、端口与代理配置均与 `packages.json`、`commands.json` 一致；
- 卸载后软件源、服务覆盖、代理配置与 lock 文件均已清理。
