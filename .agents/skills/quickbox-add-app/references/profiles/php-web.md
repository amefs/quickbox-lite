# PHP Web profile

适用于由 nginx + `php-fpm` 直接托管、无独立后台 daemon 的 PHP Web 应用（参考 `rutorrent`、`h5ai`、`speedtest`）。

## Prerequisites

- 目标系统具备仓库当前约定的 `php-fpm` 版本（当前为 `php8.4-fpm`，socket 为 `/run/php/php8.4-fpm.sock`）及应用所需 PHP 扩展；具体版本号以仓库最新 `installpackage-rutorrent` / `installpackage-h5ai` 为准。

## Repository mapping

典型文件：

```text
packages/package/install/installpackage-<app>
packages/package/remove/removepackage-<app>
packages/package/update/updatepackage-<app>   # 可选；用于更新 Web 源码并刷新 opcache
setup/scripts/<app>.sh                        # 可选；仅接入安装器时提供
```

## Acquire

- 通过官方 release tarball 或固定 tag/branch 的 `git clone` 获取前端/PHP 源码；
- 校验下载/解压结果非空且退出码为 0，避免直接覆盖现有目录前未做校验。

## Install

1. 安装 `php8.4-fpm` 及所需 PHP 扩展（`APP_PHPDEPS`），确认 `/etc/php/8.4/fpm/php.ini` 存在；
2. 将应用部署到 `/srv/<app>`（或仓库同类 Web 根目录），并设置属主为 `www-data:www-data` 及合理的读写权限；
3. 按需调整 `php.ini` 必要参数（仅改最小必需项，不破坏其他 PHP 应用）；
4. 编写 `/etc/nginx/apps/<app>.conf`，静态路径使用 `qbNginxAuth plain`，PHP `location` 使用 `qbNginxAuth fastcgi` 与 `fastcgi_pass unix:/run/php/php8.4-fpm.sock;`；
5. 重启 `php8.4-fpm`（必要时通过 `/usr/local/bin/quickbox/system/auxiliary/php-fpm-cli` 清理 opcache）并执行 `nginx -t && nginx -s reload`；
6. 确认生效后写入 `/install/.<app>.lock`。

## Configure

- 在 nginx heredoc 中注意转义 `$fastcgi_script_name`、`$document_root`、`$request_filename` 等 nginx 变量，防止被 shell 提前展开；
- `fastcgi_param SCRIPT_FILENAME` 必须与实际部署目录一致，且放在 `qbNginxAuth fastcgi` 附近，确保 `qbAuthMigrate` 切换认证方式时能正确注入 `REMOTE_USER` / `AUTH_USER`；
- 若应用使用独立非管理员 Basic Auth 账号且刻意不参与 SSO 迁移（参考 `h5ai`），在 nginx 配置中标记 `# qb-auth-lock: basic`。

## Service

- 此类应用复用共享的 `nginx` 与 `php8.4-fpm`，**不创建独立 systemd 服务**；
- 在 `setup/dashboard/ws/config/packages.json` 中**省略 `services`**，也不向 `commands.json` 的 `systemctl.targets` 添加伪服务（参考 `rutorrent`、`h5ai`、`speedtest`）。

## Update

- 获取新版本源码到临时目录，保留用户配置文件与自定义插件后原子替换 `/srv/<app>`；
- 修正 `www-data:www-data` 权限，刷新 `php8.4-fpm` opcache 并按需 reload nginx。

## Remove

- 删除 `/srv/<app>`（或按卸载文案保留/清理用户数据）与 `/etc/nginx/apps/<app>.conf`；
- reload nginx 并移除 `/install/.<app>.lock`；
- 不要卸载共享的 `php8.4-fpm` 或 `nginx`。

## Verify

- `nginx -t` 通过且 `php8.4-fpm` 处于运行状态；
- PHP 页面、静态资源和关键接口通过子路径与认证 gate 均返回预期结果，无 `502 Bad Gateway` 或 `File not found.`；
- `packages.json` 中无伪造 service，Dashboard 菜单与 PMC 状态显示正常。
