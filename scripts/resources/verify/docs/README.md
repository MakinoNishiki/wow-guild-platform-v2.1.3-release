# 真实本地浏览器验证宿主

```text
verify/
├── local.cjs       回环PGlite/TLS网关、真实server.js和Chrome集成流程
└── docs/README.md  运行依赖、证据和隔离边界
```

从仓库根运行 `node scripts/resources/verify/local.cjs --verify`。需要独立PGlite模块（WB_PGLITE_PATH）、Playwright和已安装Chrome、Python3/Pillow/fontTools及pwsh（本地TLS证书）；NODE_PATH/PYTHONPATH按本机工具设置。不读取.env中的凭据，应用子进程的Supabase地址/全部对应key都替换为本次回环网关与随机合成令牌。只绑定127.0.0.1:15682；不访问正式数据库，不提交/推送。

从现有已核对本地快照和原件生成初始资源目录，真实执行SQL30/31/35/49/50/52/53/54/57/63。生成忽略的backup/req221-local-*保存DB、任务文件、隔离测试游戏目录和截图；不清理或移动真实游戏、生产资源或既有备份。无--verify则运行本地查看服务，Ctrl+C停止。

--verify通过真实Chrome操作后台/图鉴/字体/方案导出，并核对数据库与磁盘SHA；包含故障注入、撤权和worker重启恢复。目录选择器替换为只允许访问本次隔离测试游戏目录的桥，实际文件备份/安装/恢复逻辑与读写照常执行；不冒充本人原生目录授权或游戏实机验收。网关只实现本任务所需API，返回空结果的无关模块不算回归通过。运行结果见REQ-221修改报告，生产Caddy/EdgeOne另验。

查看已验收数据：`node scripts/resources/verify/local.cjs --resume backup/req221-local-<本机记录>`；仅允许本仓库backup中的本任务隔离库，重新启用本地合成超管，不接触生产账号。登录local-admin@example.invalid / LocalTest221!，普通对照账号local-viewer@example.invalid同密码。该密码只用于合成测试网关，不能用于正式站。已有测试数据包括下架字体、历史方案和任务失败样本，不当作空白生产初始化。

人工查看入口http://127.0.0.1:15683/#/resources。15683仅本地同源代理，替换公开测试配置中的Auth地址，向后仍是同一个真实server.js和隔离库；无须向系统安装测试证书。自动化直测15682时使用当前测试证书。只开放回环端口，不作为生产部署方式。

网站管理的「素材与版本」专项可用 `node scripts/resources/verify/local.cjs --verify-library`。脚本选取十二条本地家具资料，使用隔离的 SQL 63/64、正式路由和 Chrome 验证侧栏切换、刷新、旧链接、草稿保存、PNG 上传、发布、版本记录和权限。人工查看用 `--library`，打开回环代理的 `/preview/library` 可用本次合成超管直接体验。正式应用沿用原登录和权限校验。旧书签 `/#/resources` 会自动进入同一栏目。用 `WB_LOCAL_TEST_PORT` 指定其它应用端口时，人工查看端口为指定值加一。
