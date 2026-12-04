# 静态资源工具

`core.cjs` 校验清单、文件边界、下载与原包恢复；`manage.cjs` 提供命令入口和暂存门禁；`inventory.cjs` 只生成已验收的初始版本清单，不覆盖发布版本。

`enable-version.py` 是服务器一次性运维入口，校验并重载 Caddy 以开通固定版本下载；默认只预检，不收集或输出站点凭据，认证校验沿用现有容器入口的密码处理。

```text
resources/
├── core.cjs
├── manage.cjs
├── inventory.cjs
├── enable-version.py
├── import-catalog.cjs  接管材料与幂等分批导入
├── worker.cjs          受限子进程与自包含GLB检查
├── process-font.py     真实PNG/字体检查及JSON样张
├── verify-db.cjs       PGlite隔离迁移与事务回归
├── verify/             实际应用/Chrome的隔离验证宿主
└── docs/README.md
```

清单来自 `data/static-resources/manifest.json`，资源业务流程及网址不变。运行 `node scripts/resources/manage.cjs check` 检查；`sync --group fonts` 或 `sync --group housing` 按固定版本补缺。恢复前仅追加当前 Git 的 `info/exclude`，不改 `.gitignore`、全局配置或既有条目。原文件有改动时拒绝覆盖。

`restore --archive 原包路径` 只接收清单已登记整包 SHA-256 的 ZIP；需要多个包时重复传入 `--archive`。Windows 使用系统 tar，Linux 使用 unzip；仅恢复所选组的受管二进制，许可和说明继续留在 Git。中断后可重新运行；已验证文件复用，损坏下载不发布。

2026-12-03：REQ-220 初始资源管理工具；后续版本发布及运维流程见 `docs/静态资源维护.md`。

同日提交门禁修补：`isManagedPath` 按目录与不区分大小写的二进制后缀识别所有文件名；`groupOf` 继续严格验证恢复清单路径。密钥钩子关闭重命名检测，并在暂存枚举或内容读取失败时拒绝提交；中文与空格文件名纳入实际扫描。

2026-12-04 REQ-221：新增数据库目录接管、隔离处理与真实事务验证。旧映射仅作初始材料，后续运营绑定以数据库为准；worker在受限任务目录输出JSON和不可变素材，不生成前端代码。verify-db需要独立PGlite测试工具，不是产品运行依赖。见[运行与接管](../../../docs/REQ-221-资源后台运行与接管.md)。
