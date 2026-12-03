# Deployment profiles

Deployment profile 只描述“应用如何部署和运行”，不重复 setup、dashboard、i18n 等公共接线。

## 选择方式

先查看上游官方发布方式和仓库已有实现，再选择最接近的 profile。

| Profile | 适用形态 | 仓库代表应用 | 参考文档 |
| --- | --- | --- | --- |
| `native-binary` | 官方提供可直接运行的二进制或静态制品 | `alist`, `filebrowser`, `authelia`, `rclone` | `profiles/native-binary.md` |
| `package-manager` | 主要通过 `apt` 源或 `.deb` 包管理器安装 | `plex`, `jellyfin`, `emby`, `syncthing`, `fail2ban` | `profiles/package-manager.md` |
| `container` | 以 Docker Compose + oneshot systemd 运行 | `pbh` | `profiles/container.md` |
| `python-venv` | 基于 `pyenv` / virtualenv / `pip` 安装 | `flexget`, `sabnzbd`, `art`, `denyhosts` | `profiles/python-venv.md` |
| `node-npm` | 基于 `qbEnsureNodejs` / `npm` 安装 | `flood`, `novnc` | `profiles/node-npm.md` |
| `php-web` | nginx + `php-fpm`，无独立 daemon 服务 | `rutorrent`, `h5ai`, `speedtest` | `profiles/php-web.md` |
| `source-build` | 目标环境从源码/tarball 编译构建 | `qbittorrent`, `deluge`, `rtorrent`, `mktorrent` | `profiles/source-build.md` |
| `system-addon` | 无 Web UI 的系统工具、网络或挂载组件 | `ffmpeg`, `linuxrar`, `cifs`, `nfs`, `lecert` | `profiles/system-addon.md` |
| `custom` | 不符合以上模式 | — | 按下方契约建立独立 profile |

`updatepackage-<app>` 与 `setup/scripts/<app>.sh` 在各 profile 中均为可选文件，取决于应用是否支持原地升级及是否加入安装器 TUI/CLI。

## Profile 契约

新增 profile 时保持相同章节，便于主 skill 统一调用：

1. **Prerequisites**：目标运行环境要求。
2. **Acquire**：如何获得版本和制品。
3. **Install**：安装位置与安装动作。
4. **Configure**：配置、数据、用户、端口和凭据。
5. **Service**：启动、停止、重启和开机启动方式。
6. **Update**：升级边界、数据兼容和失败恢复。
7. **Remove**：需要清理与需要保留的内容。
8. **Verify**：该 profile 独有的验证点。
9. **Repository mapping**：该 profile 对应哪些 quickbox-lite 文件。

## 扩展原则

- 先复用仓库已有模式，再新增 profile。
- 不因为某个应用当前采用某种方式，就把该方式写成整个 skill 的前提。
- Profile 只记录目标运行要求与实现约束；验证载体由当前可用环境决定。
