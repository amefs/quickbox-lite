# 验收流程

验证分层执行。能运行的层级尽量运行；环境不具备条件时记录未执行项。

## 1. 静态检查

优先执行仓库已有检查：

```bash
python3 scripts/lint-package-scripts.py
bash scripts/check-system-script-syntax.sh
python3 scripts/lint-repo-files.py
git diff --check
```

若改动了 Python 测试或脚本，补充运行：

```bash
uv run --locked flake8
uv run --locked pyright
```

对新增 shell 文件额外运行 `bash -n`，若修改了 `setup.sh`、`onekey.sh` 或 CI `shell-linter` 覆盖的系统脚本，建议同步运行 `shellcheck`；确保可执行脚本（以 `#!` 开头）具有 `100755` 权限、非脚本文件为 `100644`（可用 `python3 scripts/lint-repo-files.py --fix` 修复）。

若当前输入是无 `.git` 元数据的源码包，依赖 Git 索引的检查可能无法运行，应明确说明原因。

## 2. 仓库测试

按仓库当前依赖管理方式执行与本次改动相关的测试，例如：

```bash
uv run --locked pytest -q tests/setup tests/lint
```

只接入一个应用时，优先先跑最相关的测试，再决定是否扩大范围（改动 `packages/system/` 或 CLI 契约时补充 `tests/operations`；改动 Dashboard 且需要浏览器回归时在 `e2e/` 运行 `npm run typecheck && npm test`）。

## 3. 生命周期集成验证

在与目标运行环境兼容的隔离环境中验证 install / update / remove。可选载体包括目标机、VM 或一次性容器，使用当前实际可用的方式即可。

验证重点：

- install 生成预期二进制、配置、服务、代理和 lock；
- 关键命令失败时 install 返回失败；
- 服务启停顺序正确；
- update 不覆盖用户数据，并在失败时保持可恢复状态；
- remove 清理自身创建的内容；
- 敏感信息不进入共享日志。

如果使用容器做测试，选择与目标运行环境相容的基础环境，并在测试流程中显式准备依赖；容器只是可选验证载体。

## 4. Web 与 nginx

Web 应用额外验证：

- 生成的 nginx 配置语法正确；
- 子路径行为符合 `references/reverse-proxy.md`；
- 页面、静态资源、API 和应用关键协议均正常；
- 大文件或流媒体应用按其实际场景验证 buffering、Range 和 timeout。

## 5. Dashboard 构建

修改 dashboard 源码后，从仓库 CI、lockfile 和 package scripts 确认所需 Node/包管理器版本（当前为 Node 24）：

- `setup/dashboard/ws/`：`npm run lint && npm test && npm run build`，并执行与 CI 一致的入口冒烟检查 `NODE_ENV=test node -e "require('./dist/server.js'); process.exit(0)"`
- `setup/dashboard/web/`：`npm run lint && npm run build`

生成物是否需要提交，以仓库当前 CI 和版本控制状态为准。若仓库跟踪生成物，确认 build 结果已经包含新增 package 元数据、命令白名单、菜单、i18n 和静态资源；不要通过直接编辑 dist 来补齐缺失内容。

## 6. 目标环境端到端

条件允许时完成最终验证：

1. 通过 quickbox-lite 的实际安装入口安装；
2. 确认服务状态和 dashboard 状态一致；
3. Web 应用从最终 URL 可正常使用；
4. 执行一次 update；
5. 执行 remove，并确认可以重新安装。

交付说明中区分“已验证”和“未验证”的层级，不把静态检查或隔离测试描述成目标环境端到端通过。
