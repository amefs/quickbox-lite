# Deployment profiles

Deployment profile 只描述“应用如何部署和运行”，不重复 setup、dashboard、i18n 等公共接线。

## 选择方式

先查看上游官方发布方式和仓库已有实现，再选择最接近的 profile。

| Profile | 适用形态 | 状态 |
| --- | --- | --- |
| `native-binary` | 官方提供可直接运行的二进制或静态制品 | 已有详细规范 |
| `package-manager` | 主要通过目标系统包管理器安装 | 按需扩展 |
| `container` | 应用以容器作为主要运行单元 | 按需扩展 |
| `source-build` | 目标环境需要从源码构建 | 按需扩展 |
| `custom` | 不符合以上模式 | 先总结约束，再建立独立 profile |

“按需扩展”表示结构已预留，但不能据此假定仓库已经支持该部署方式。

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
