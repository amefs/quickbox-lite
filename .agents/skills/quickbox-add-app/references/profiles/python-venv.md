# Python venv profile

适用于基于 `pyenv` / `virtualenv` / `venv` + `pip` 安装，并通常以用户级 systemd 服务或定时/CLI 任务运行的 Python 应用（参考 `flexget`、`sabnzbd`、`art`）。

## Prerequisites

- 目标环境已安装 `pyenv`（依赖 `/install/.pyenv.lock`；缺失时先调用 `installpackage-pyenv` 并加载 `/root/.bash_pyenv`）；
- 若依赖需要编译 C 扩展（如 `cryptography`、`lxml`），需在 `APP_BASEDEPS` 中声明对应系统开发包（如 `libffi-dev`、`python3-dev` 等）。

## Repository mapping

典型文件：

```text
packages/package/install/installpackage-<app>
packages/package/remove/removepackage-<app>
packages/package/update/updatepackage-<app>   # 可选；用于 venv 内升级依赖与主包
setup/scripts/<app>.sh                        # 可选；仅接入安装器时提供
```

## Acquire

- 确认上游支持的 Python 主次版本，通过 `/opt/pyenv/bin/pyenv versions` 检查对应版本是否存在，不存在时通过 `pyenv install` 安装；
- 在独立虚拟环境内使用 `pip install` 安装上游包（或下载 release tarball 后 `pip install -r requirements.txt`），优先固定兼容版本范围避免上游破坏性升级。

## Install

1. 检查 `/install/.pyenv.lock`，缺失时自动安装 `pyenv`；
2. 安装系统级构建/运行依赖（`APP_BASEDEPS`）；
3. 以目标用户身份（`sudo -u "${username}" -H`）在 `/home/${username}/.local/<app>/` 下创建隔离的 Python 虚拟环境，避免污染系统 Python；
4. 在虚拟环境中升级 `pip`/`wheel` 并安装应用及可选集成插件；
5. 若为 Web 应用，按 `references/touchpoints.md` 分配端口、写入应用配置与 `/etc/nginx/apps/<app>.conf`（接入 `qbNginxAuth`）；
6. 创建 systemd unit（如有常驻服务），启动并确认成功后写入 lock（全局锁或按用户锁需与 `packages.json` 一致）。

## Configure

- 配置和数据目录放在 `/home/${username}/.config/<app>/`（或上游约定路径），并保证归属 `${username}:${username}`；
- 需要同步面板管理员密码时，遵循 `references/touchpoints.md` 的凭据解密约定并同步更新 `packages/system/users/changePass`；
- 仅提供 CLI / 定时任务的应用（如 `art`）不创建伪 systemd 服务，在 `packages.json` 中省略 `services` 并按需设为 `boxonly: true`。

## Service

- systemd unit 的 `ExecStart` 直接指向虚拟环境内的绝对路径（如 `/home/${username}/.local/<app>/bin/<app>`），并声明 `WantedBy=multi-user.target`；
- 由于运行进程名常为通用的 `python`/`python3`，`packages.json` 中 **必须配置 `systemdUnit`**（参考 `flexget`、`sabnzbd`），避免 Dashboard 的 `ps` 匹配误判。

## Update

- 常见顺序：`systemctl stop` -> 在虚拟环境内 `pip install --upgrade <app>` -> `systemctl start`；
- 更新保留用户配置、数据库和虚拟环境外的数据；升级失败返回非零状态并尽量恢复服务。

## Remove

- 停止并禁用 systemd unit，删除 unit 文件、nginx 配置、端口记录；
- 删除 `/home/${username}/.local/<app>/` 虚拟环境目录、按卸载文案约定处理配置/数据目录，并移除 lock 文件；
- 不要卸载共享的 `pyenv` 或其他应用使用的 Python 版本。

## Verify

- 虚拟环境内 `<venv>/bin/<app> --version` 可正常执行，不依赖系统 `PATH`；
- 服务通过 `systemdUnit` 在 Dashboard 中状态与自启开关显示一致；
- 升级后配置与数据保留，卸载后虚拟环境、unit、代理和 lock 均已清理。
