# System addon profile

适用于无 Web UI 的系统工具、编解码器、挂载组件、网络或证书工具（参考 `ffmpeg`、`linuxrar`、`cifs`、`nfs`、`lecert`、`mktorrent`）。

## Prerequisites

- 明确目标发行版/架构支持范围及内核/系统能力要求（如内核模块、挂载权限、域名 DNS/80 端口等）；
- 区分“纯命令行工具”（无后台服务）与“系统级后台服务”（如 `smbd`、`nfs-server`）。

## Repository mapping

典型文件：

```text
packages/package/install/installpackage-<app>
packages/package/remove/removepackage-<app>
packages/package/update/updatepackage-<app>   # 可选；多数系统工具随 apt 升级或重装即可
setup/scripts/<app>.sh                        # 可选；仅加入安装器 TUI/CLI 时提供
```

## Acquire

- 优先通过官方 `apt` 仓库、官方静态包或可信源码获取；
- 若依赖系统包管理器，统一使用 `DEBIAN_FRONTEND=noninteractive`，并沿用 `_installSystemUpdates` 的 dpkg 锁恢复逻辑。

## Install

1. 检查前置条件与互斥/冲突状态（例如需要特定参数时在 `OPT GENERATOR` 阶段校验）；
2. 安装软件包或二进制，确保退出码为 0 并可用 `command -v <bin>` 或 `<bin> --version` 验证；
3. 若为系统服务（如 `cifs`、`nfs`），写入对应系统配置（注意备份/幂等修改），按需创建凭据或共享目录并设置权限；
4. 若有服务则 `systemctl enable --now` 并确认运行成功；最后写入 `/install/.<app>.lock`。

## Configure

- **跳过 Web 入口**：无需创建 `/etc/nginx/conf.d/`、`/etc/nginx/apps/`、`menu.ts` 菜单项和品牌图标；
- 若需要用户在 CLI 中提供额外参数（如域名、认证信息，参考 `lecert`），在 `packages.json` 中设置 `boxonly: true` 并配置 `install` 提示 key，引导用户通过 `box install <app>` 执行；
- 若属于纯安装器辅助工具（如 `ffmpeg`、`linuxrar`），可按仓库既有模式决定是否注册到 `packages.json`（仅当需要在 Dashboard PMC 展示/管理时注册）。

## Service

- 无后台服务的工具在 `packages.json` 中**省略 `services`**，不向 `commands.json` 的 `systemctl.targets` 添加项；
- 有系统级后台服务时（如 `smbd`、`nfs-server`），`packages.json` 中 `username` 填真实系统用户（如 `"root"`），优先配置 `systemdUnit`，并在 `commands.json` 同步放行。

## Update

- 由系统 `apt` 托管的组件通常无需单独提供 `updatepackage-<app>`；
- 若通过静态二进制或脚本维护，提供 `updatepackage-<app>` 时需保留既有系统配置并校验更新后命令可用。

## Remove

- 若有服务，先 `systemctl stop` / `disable`；
- 卸载对应软件包或删除二进制文件，还原或清理本脚本创建的系统配置（不误删用户数据目录或其他组件共享配置）；
- 移除 `/install/.<app>.lock`。

## Verify

- CLI 工具可执行且版本/核心子命令返回成功；
- 系统服务（如有）在 Dashboard 服务控制中状态与自启开关一致；
- 未产生多余的 nginx 配置或失效菜单项；卸载后系统配置与 lock 已清理且不影响其他服务。
