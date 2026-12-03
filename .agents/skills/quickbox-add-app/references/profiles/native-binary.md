# Native binary profile

适用于上游提供 Linux 可执行文件或压缩制品、由 quickbox-lite 直接安装并通过系统服务管理的应用。

## Prerequisites

- 目标运行环境为仓库支持的 Linux 架构，且具备下载与解包所需的基础工具（如 `curl`/`wget`、`tar`/`unzip`、`jq` 等，缺失时显式检查并报错）。

## Repository mapping

典型文件：

```text
packages/package/install/installpackage-<app>
packages/package/remove/removepackage-<app>
packages/system/auxiliary/get<app>.sh        # 可选；也可在 installpackage 中直接下载
packages/package/update/updatepackage-<app>   # 可选；仅支持原地升级时提供
setup/scripts/<app>.sh                        # 可选；仅加入 setup 安装器时提供
```

包脚本的章节、函数、锁机制和 `getopt` 形式以 `packages/package/README.md`、`packages/package/templates/{install,remove,update}.sh.template` 和 `scripts/lint-package-scripts.py` 为准。

## Acquire

`get<app>.sh` 负责版本解析、架构映射、下载、解包和安装二进制。

要求：

- 从上游真实 release 信息确认资产命名和支持架构；
- 未知架构明确失败；
- 临时目录自动清理；
- 下载或解包失败返回非零状态；
- 安装后用应用提供的版本/帮助命令确认二进制可执行；
- 上游提供可校验摘要时，优先校验下载内容；
- 不把配置和服务创建塞进获取脚本。

脚本依赖应显式检查，并按仓库约定提供必要的降级路径。

## Install

install 脚本负责：

1. 获取 quickbox-lite 管理用户和必要凭据；
2. 分配应用端口或其他资源；
3. 初始化数据目录和应用配置；
4. 创建 Web 代理配置（仅 Web 应用）；
5. 创建目标运行环境需要的服务定义；
6. reload 必要的系统服务；
7. 启动应用并确认关键命令成功；
8. 最后写入应用安装状态。

端口分配（先用 `grep -rn 'APP_WEB_PORT_LOW' packages/package/install/` 确认空闲端口段，按 50 端口步长分配并写入 `/install/${username}.<app>.port`）、目录结构、服务命名和认证方式遵循 `references/touchpoints.md` 的跨 Profile 公共约定，不自行发明另一套规则。

敏感初始化命令如果会输出密码或 token，必须避免进入共享日志。

## Configure

修改上游生成的配置时，尽量只改所需字段，不重写未知字段。

至少确认：

- 监听地址符合 quickbox-lite 的代理边界；
- 端口与记录文件一致；
- base path 与 nginx location 一致；
- 配置和数据目录归目标用户所有；
- 配置失败不会被当作安装成功。

需要复用面板管理员凭据时，按 `references/touchpoints.md` 中“复用面板管理员凭据”的统一约定解密 `/root/.admin.info`，并同步更新 `packages/system/users/changePass`。

## Service

服务定义沿用仓库现有管理方式和命名习惯（systemd unit 需声明 `WantedBy=multi-user.target`）。若使用模板实例，dashboard 的 `services.<key>`、`systemdUnit`、`commands.json` 白名单和实际 unit 名必须一致。

不要把“systemd”提升为整个 quickbox-add-app skill 的通用前提；它属于当前 profile/目标运行方式。

## Update

常见顺序：

```text
stop -> 获取新制品 -> 替换 -> start
```

更新默认不删除用户数据和配置。获取新制品失败时，应尽量恢复原服务状态，并返回失败。

若应用不能安全地原地替换二进制，应先按上游升级要求调整流程。

## Remove

清理本 profile 创建的内容：服务定义、代理配置（`/etc/nginx/conf.d/<app>.conf`、`/etc/nginx/apps/<app>.conf`）、端口记录、二进制和应用数据，并移除安装状态。

是否删除用户数据必须与 dashboard 的卸载文案一致。

## Verify

除通用验证外，至少确认：

- 资产与目标架构匹配；
- 二进制可执行；
- 配置文件包含期望的监听地址、端口和 base path；
- 服务可以启动和停止；
- update 不覆盖用户数据；
- remove 后本 profile 创建的文件均已清理。
