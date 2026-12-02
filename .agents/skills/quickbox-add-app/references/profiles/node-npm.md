# Node.js / npm profile

适用于基于 Node.js 运行时和 `npm` 安装的 Web 或服务应用（参考 `flood`、`novnc`）。

## Prerequisites

- 通过 `bash /usr/local/bin/quickbox/system/auxiliary/qbEnsureNodejs` 确保目标系统具备受支持的 Node.js 与 `npm` 版本，不要自行编写另一套 NodeSource 安装逻辑。

## Repository mapping

典型文件：

```text
packages/package/install/installpackage-<app>
packages/package/remove/removepackage-<app>
packages/package/update/updatepackage-<app>   # 可选；用于升级 npm 包并重启服务
setup/scripts/<app>.sh                        # 可选；仅接入安装器时提供
```

## Acquire

- 确认上游发布方式（npm registry 全局包、独立目录 `npm ci --omit=dev`，或 release tarball）；
- 若涉及原生 addon 编译（`node-gyp`），在 `APP_BASEDEPS` 中声明所需编译工具链。

## Install

1. 调用 `bash /usr/local/bin/quickbox/system/auxiliary/qbEnsureNodejs` 准备 Node.js 运行时；
2. 安装应用包（全局 `npm install -g <pkg>` 或在 `/opt/<app>` / `/srv/<app>` 下独立安装依赖），检查命令退出码；
3. 按 `references/touchpoints.md` 分配本地监听端口（如适用），写入应用配置与 `/etc/nginx/apps/<app>.conf`（接入 `qbNginxAuth`，WebSocket 应用注意 `Upgrade`/`Connection` 头）；
4. 创建 systemd unit，启动并确认成功后写入 lock。

## Configure

- 绑定到 `127.0.0.1:<port>`，由 nginx 与 `qbNginxAuth` 统一承接外部访问和认证；
- 应用支持 base path 时（如 `flood` 的 `--baseuri`），确保启动参数与 nginx `location`、`menu.ts` 路径完全一致；
- 避免将应用自带认证与网关认证重复叠加，除非上游强制要求（此时按 `references/reverse-proxy.md` 核实认证头冲突）。

## Service

- systemd unit 的 `ExecStart` 使用明确的可执行路径（或 `/usr/bin/env <bin>`），并声明 `WantedBy=multi-user.target`；
- 由于进程名常表现为 `node`，`packages.json` 中 **优先显式配置 `systemdUnit`**（参考 `flood`），并在 `commands.json` 放行对应 target。

## Update

- 常见顺序：`systemctl stop` -> `npm install -g <pkg>@latest`（或在应用目录更新依赖并重建） -> `systemctl start`；
- 保留用户配置与数据目录，失败返回非零状态并尽量恢复原服务。

## Remove

- 停止并禁用 systemd unit，删除 unit 文件、nginx 配置与端口记录；
- 执行 `npm uninstall -g <pkg>` 或删除应用安装目录，按卸载文案处理用户数据，移除 lock；
- 不要卸载系统共享的 Node.js（Dashboard 自身依赖 Node.js）。

## Verify

- `qbEnsureNodejs` 通过后应用二进制/入口可执行；
- WebSocket / API 与子路径反代正常，无路径前缀丢失；
- 卸载后不破坏 Dashboard 所依赖的 Node.js 环境。
