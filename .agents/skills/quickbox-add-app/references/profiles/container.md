# Container profile

适用于以 Docker / Docker Compose 作为主要运行单元，并通过 `Type=oneshot` systemd unit 纳入 quickbox-lite 服务管理的应用（参考 `packages/package/install/installpackage-pbh`）。

## Prerequisites

- 目标环境已安装 Docker 与 Docker Compose 插件（依赖 `/install/.docker.lock`；未安装时在 install 脚本中先调用 `installpackage-docker` 或明确报错）。

## Repository mapping

典型文件：

```text
packages/package/install/installpackage-<app>
packages/package/remove/removepackage-<app>
packages/package/update/updatepackage-<app>   # 可选，用于镜像拉取与重建
```

## Acquire

- 通过 `docker-compose.yml` 声明上游镜像与 tag，在首次启动或更新时由 `docker compose pull` 拉取镜像；
- 若镜像源或架构有特殊要求（如 `amd64`/`arm64`），先确认上游多架构 manifest 是否完整。

## Install

1. 检查 `/install/.docker.lock`，缺失时自动安装 Docker 或返回失败；
2. 分配宿主机端口（遵循 `references/touchpoints.md` 的空闲端口段约定并写入 `/install/${username}.<app>.port`）并确认不冲突；
3. 创建持久化配置/数据目录（如 `/home/${username}/.config/<app>/`）并设置正确的宿主机 UID/GID 与目录权限；
4. 生成 `docker-compose.yml`；
5. 创建 `Type=oneshot`、`RemainAfterExit=true`、`WantedBy=multi-user.target` 的 systemd unit（`ExecStart=docker compose up -d`、`ExecStop=docker compose down`）；
6. 如为 Web 应用，按需在 `/etc/nginx/conf.d/<app>.conf` 定义 `upstream`，并在 `/etc/nginx/apps/<app>.conf` 编写 `location` 与 `qbNginxAuth`；
7. 执行 `systemctl enable --now <service>` 并确认容器处于健康/运行状态（主用户从 `/root/.admin.info` 读取，不要照抄旧脚本中遍历 `/root/.qbuser/` 的历史循环）；
8. 写入安装 lock（`/install/.<app>.lock` 或 `/install/.${username}.<app>.lock`，需与 `packages.json` 严格一致）。

## Configure

- 尽量将容器端口绑定到 `127.0.0.1:<port>`，避免绕过 nginx 与 `qbNginxAuth` 直接暴露到公网；
- 将配置、数据库和日志目录挂载到 `/home/${username}/.config/<app>/` 等宿主机持久化路径；
- 敏感凭据优先通过环境变量文件或配置文件传入，避免写入共享安装日志。

## Service

- systemd unit 使用 `Type=oneshot` + `RemainAfterExit=true`，声明 `Requires=docker.service`、`After=docker.service` 与 `WantedBy=multi-user.target`；
- `WorkingDirectory` 指向 `docker-compose.yml` 所在目录；
- `packages.json` 中 `services.<key>` **必须配置 `systemdUnit`**（此时省略 `process`，Dashboard 会走 `systemctl show` 检查 unit 的 `ActiveState`，参考 `pbh`）；`commands.json` 同步放行对应 systemd unit。

## Update

- 常见顺序：`docker compose pull` -> `systemctl restart <service>`（或 `docker compose up -d --remove-orphans`）；
- 更新前保留宿主机挂载的配置与数据目录；拉取失败时返回非零状态且不破坏现有运行容器。

## Remove

- `systemctl stop` 并 `disable` systemd unit（触发 `docker compose down`）；
- 删除 systemd unit、nginx 配置（`/etc/nginx/conf.d/`、`/etc/nginx/apps/`）、端口记录、`docker-compose.yml`、挂载数据目录（与卸载文案一致）及对应 lock 文件；
- 按同类实现决定是否清理未使用的镜像（如 `docker rmi`）。

## Verify

- Docker 与 Compose 可用，容器启动后状态为 running/healthy；
- 宿主机端口仅按预期监听，nginx 反代与认证 gate 生效；
- 更新后挂载数据保留；卸载后容器、unit、代理与 lock 均已清理。
