# 最终隔离profile的本机护栏测试

```text
auth-email-integration/
├── profile_test.py  新七服务配置、实际image ID、篡改清理、失败调度及资源下限
├── cleanup_test.py  最终临时产物的路径/指纹/挂载/私有状态/镜像引用护栏
├── rpc.test.cjs     实际Node入口的调用者JWT、本人参数及表写服务身份回归
├── readiness.test.cjs 就绪分层探测、TLS分类、有限等待与秘密不外泄回归
├── sdk-expiry.test.cjs 固定真实UMD与合成HTTP验证按需刷新及隔离JWT期限契约
└── docs/README.md   本说明
```

只调用合成Docker边界替身，不启动容器/发邮件/连接数据库。原stack16项与原生323不重跑；本测试不能证明真实Caddy语法、PostgREST字段、RLS或原生验证码行为。实际结果由新授权隔离运行报告决定。

RPC测试仅本机HTTP和合成HTTPS替身；先红后绿3项，不冒称已贯通原生数据库。当前Python8项；全项目218历史基线按用户要求复用未受影响部分，既有图标测试波动独立保留。

首次实机ready失败后，仅补诊断：新增Node6项、Python2项（当前护栏10项）。不会把这些替身测试称为Auth/TLS根因已修复；新证据需同一已授权隔离栈回传。

第二轮Auth退出1后，固定源码定位到测试init抢先创建Auth所有函数，新增迁移顺序护栏先红后绿，Python当前11项。该护栏只检查部署契约；本机无Postgres/Docker，没有把函数权限错误的源码证明描述为本机真实数据库复现，原生启动修正仍待服务器验证。

第三轮Auth实际启动/业务schema成功；新增真实SDK2项：70秒JWT触发按需刷新（即使autoRefreshToken=false）、profile期限应支持正常读取而不立即刷新，后者先红后绿（改180秒）。Python增加仅失败链重试护栏，当前12项。两项剩余原生/SDK实测问题待重试，不把合成HTTP刷新复现当RLS或599已修好。

第四轮reauth599真实通过；SDK/raw REST均401。补Auth默认角色与数据库已初始化普通角色的显式契约，先红后绿，Python13项；定向重试现在仅SDK链。原生令牌声明布尔检查和22023安全分类不构成自己签发/改写令牌，不放宽权限或JWT校验；global负例需确认为原生撤销错误。

第五轮SDK42/0真实隔离完成；新增最终清理护栏18项，本目录Python共31/31。清理测试只使用合成文件/Docker替身，不构成服务器已清理证明；实际cleanup已由操作方回传completed，详见最终报告；本机测试本身不代替该服务器证据。

清理审查发现的配置mtime误判与部分删除不能重试两项P2已修复：流式合成配置SHA、私有检查点和目录device/inode护栏；测试覆盖保留mtime改动、陌生文件、同名重建、删掉主manifest后续清和镜像删除失败留现场。--no-prune回归先红后绿；完整5包/4补丁内容链本机烟测通过（Docker替身、15个自有临时路径），不是服务器清理证明。本机readiness同名ZIP为重打包副本，仅烟测临时替换它的归档pin，最终源码/清单pin仍完全匹配；交付清理工具保持服务器已回传b62c原始ZIP指纹不变。
