# Web 子路径反代

仅适用于有 Web UI 的应用。

## 先确认应用的路径模型

不要先决定 rewrite。先验证应用在 `/<app>/` 下运行时：

- HTML 中生成的静态资源 URL；
- API 请求 URL；
- WebSocket/SSE 路径（如有）；
- WebDAV、下载、Range 请求等特殊路径（如有）。

应用支持 base path 时，也要确认它是“服务端实际挂载到子路径”，还是“只影响前端生成 URL”。

## 两种基本模式

### 保留前缀

外部 `/app/x` 到上游仍是 `/app/x`。适用于上游实际处理该前缀的应用。

```nginx
location /<app>/ {
  proxy_pass http://<upstream>;
}
```

### 剥离前缀

外部 `/app/x` 到上游变成 `/x`。适用于上游只处理根路径、但前端或代理层能正确适配 base path 的应用。

```nginx
location /<app>/ {
  rewrite ^/<app>/(?<path>.*) /$path break;
  proxy_pass http://<upstream>;
}
```

也可以通过带 URI 的 `proxy_pass` 实现路径替换；采用哪种写法应与仓库现有 nginx 风格保持一致，并用实际请求验证结果。

## 配置文件分工与认证 gate

仓库中 Nginx 配置有明确分工：

- `/etc/nginx/conf.d/<app>.conf`：位于 `http {}` 上下文，**仅用于定义 `upstream`**；
- `/etc/nginx/apps/<app>.conf`：由站点 `server {}` 通过 `include /etc/nginx/apps/*.conf;` 加载，**存放 `location` 块与认证指令**，同时也是 `qbAuthMigrate` 默认扫描路径。文件名必须以 `.conf` 结尾。

应用 `location` 内统一调用 `qbNginxAuth`，不要手写 `auth_basic` / `auth_request` 指令：

```bash
$(bash /usr/local/bin/quickbox/system/auxiliary/qbNginxAuth proxy "/etc/htpasswd.d/htpasswd.${username}" "  ")
```

`qbNginxAuth` 支持 `plain`、`proxy`、`fastcgi` 三种模式（`qbNginxAuth <plain|proxy|fastcgi> <htpasswd-path> [indent]`），并会输出 `# qb-auth-basic-user-file:` 与 `# qb-auth-mode:` 元数据注释，供后续 `qbAuthMigrate` 在 `basic` / `authelia` / `vouch` 之间切换认证方式。自带登录的应用同样保留 gate；仅当应用因使用独立非管理员 Basic Auth 账密而刻意不参与 SSO 迁移时（参考 `h5ai`），才在配置中标记 `# qb-auth-lock: basic`。

### 占用 `Authorization` 头的应用

若应用自身 API 使用 `Authorization` 请求头（例如 Bearer/JWT token）：

1. 抓取应用登录后的一个 API 请求，确认请求头中出现 `Authorization`。
2. 确认当前启用的认证子请求（如 Authelia 的 `/authelia/authz`）会清空转发给认证网关的 `Authorization` 头（`proxy_set_header Authorization "";`），避免网关把应用 token 误判为 Basic 凭据。
3. 应用 location 仍调用 `qbNginxAuth` 保留 gate，数据路径沿用同一个前缀 location。
4. 验证两个场景：无会话请求被网关拦截（如 401/302）；已登录且携带应用 token 的请求正常返回上游响应。

## 通用检查

- `/app` 是否需要重定向到 `/app/`；
- 认证指令是否由 `qbNginxAuth` 统一生成；
- 应用的数据路径是否被 gate 拦成 302；
- 上传（PUT/POST）与下载（大文件、Range）是否分别走通；
- nginx 变量在 shell heredoc 中是否被错误展开；
- 大文件上传是否需要关闭请求缓冲；
- 长连接是否需要额外 header/timeout；
- Range、WebDAV 或应用特有协议是否正常；
- 外部 Host、scheme、port 是否正确传给上游。

## 验证

至少验证：

1. 页面返回成功；
2. 页面引用的若干静态资源可访问；
3. 一个真实 API 请求可访问；
4. 应用关键协议或下载路径可用；
5. 浏览器访问 quickbox-lite 的最终子路径无白屏、循环重定向或错误前缀。
