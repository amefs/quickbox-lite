# Native binary profile

适用于上游提供 Linux 可执行文件或压缩制品、由 quickbox-lite 直接安装并通过系统服务管理的应用。

## Repository mapping

典型文件：

```text
packages/system/auxiliary/get<app>.sh
packages/package/install/installpackage-<app>
packages/package/remove/removepackage-<app>
packages/package/update/updatepackage-<app>
setup/scripts/<app>.sh
```

包脚本的章节、函数和 getopt 形式以 `scripts/lint-package-scripts.py` 和同类应用为准。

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

端口范围、目录结构、服务命名和认证方式从仓库已有约定中选择，不自行发明另一套规则。

敏感初始化命令如果会输出密码或 token，必须避免进入共享日志。

## Configure

修改上游生成的配置时，尽量只改所需字段，不重写未知字段。

至少确认：

- 监听地址符合 quickbox-lite 的代理边界；
- 端口与记录文件一致；
- base path 与 nginx location 一致；
- 配置和数据目录归目标用户所有；
- 配置失败不会被当作安装成功。

需要复用面板管理员凭据时，按以下步骤解密 `/root/.admin.info` 的第二个字段：

1. 沿用仓库现有的 openssl 调用形式和参数，不改动算法与选项。
2. 用 `printf '%s\n'` 或 `echo` 把密文送入 openssl，保留结尾换行。
3. 不用 `printf '%s'`。
4. 解密结果为空或报 `wrong final block length` 时，检查输入结尾是否缺换行。
5. 用自造凭据做集成验证时，按 setup.sh 的格式生成：128 位十六进制口令、`printf '%s\n'` 加密、口令文件带结尾换行。

## Service

服务定义沿用仓库现有管理方式和命名习惯。若使用模板实例，dashboard 的 service key、commands 白名单和实际 unit 名必须一致。

不要把“systemd”提升为整个 quickbox-add-app skill 的通用前提；它属于当前 profile/目标运行方式。

## Update

常见顺序：

```text
stop -> 获取新制品 -> 替换 -> start
```

更新默认不删除用户数据和配置。获取新制品失败时，应尽量恢复原服务状态，并返回失败。

若应用不能安全地原地替换二进制，应先按上游升级要求调整流程。

## Remove

清理本 profile 创建的内容：服务定义、代理配置、端口记录、二进制和应用数据，并移除安装状态。

是否删除用户数据必须与 dashboard 的卸载文案一致。

## Verify

除通用验证外，至少确认：

- 资产与目标架构匹配；
- 二进制可执行；
- 配置文件包含期望的监听地址、端口和 base path；
- 服务可以启动和停止；
- update 不覆盖用户数据；
- remove 后本 profile 创建的文件均已清理。
