# REQ-227 最终隔离集成

引用《开发规范》《代码仓库内容与存放规范》与当前 Change。网站阶段已人审通过，原生323、项目218、浏览器34复用；本目录只补未验合同，不重跑原矩阵，不接真实SMTP/用户，不新增生产认证组件。

第五轮SDK安全链42/0、ready2/0、schema3/0，EXIT0；项目req227auth_5f1624a6325a已清理、既有容器不变。默认普通角色/subject/aud契约为真，SDK/raw各读本人1行；跨账号、RPC、recovery权限/通知/退出及全部读写残留矩阵通过。state=/tmp/req227-auth-3vt2iv5e、角色补丁目录=/tmp/req227-role.sX6DDg。此前通过的599/其他原生/direct/limits复用，不把各轮重复前置合成唯一测试总数。

新增cleanup.py仅负责最终登记临时产物：默认只核对，--apply校验本轮源码/补丁指纹、状态marker与合成配置SHA、无项目容器/卷/网络、镜像前后清单和引用后定点清理；私有合成compose只作流式SHA、不解析/输出内容。只删本轮新增且无引用的Node/Postgres精确ID，保留Auth/REST/Caddy及锁，image rm使用--no-prune、不改生产。新增0600检查点支持部分失败/主清单已删后的安全续清，按目录device/inode拒绝同名重建；成功后删检查点。未知修改/符号链接/树内挂载拒绝；操作方已回传checked_only→completed：16个登记路径及两张新增测试镜像已删除，既有容器身份/状态不变；生产Auth和0B锁保留。清理结束，不再运行留档命令。

第四轮：JWT180定向重试ready2/0、schema3/0、sdk-security14/1（SDK与原始REST均401）、native-reauth59910/0。599实际PUT距夹具时间3ms、完成764ms、HTTP200，现已通过。项目req227auth_ddc169fbcf23已清理、既有容器不变，EXIT1；state=/tmp/req227-auth-w3v4cy9q、SDK补丁目录=/tmp/req227-sdk.b7t9Nc。当轮只剩SDK安全链后续未完成，不将401误报为RLS行数或越权结论。

源码定位隔离缺少GOTRUE_JWT_DEFAULT_GROUP_NAME：固定Auth配置无默认值，admin建用户取该空角色，签发JWT沿用user.Role；PostgREST取JWT.role设置数据库角色，不存在角色对应SQLSTATE22023/HTTP401。补齐标准authenticated普通角色（DB早已初始化并授予authenticator可SET ROLE）；不是改写JWT或放宽RLS。新增跨组件角色护栏先红后绿，Python当前13项；SDK在REST前检查原生令牌subject/role/aud布尔契约，22023只记录固定错误码。global旧refresh必须是原生400/401及已知撤销错误，不以网络错误充拒绝证据。

当前`--retry-failed`已收敛为ready/schema与sdk-security，复用包括reauth599在内全部已通过原生证据。新profile仅增加默认角色参数，JWT仍180、资源/TLS/镜像/业务/生产不变；当轮实机401修正及RLS/RPC/global仍待重试，已由上文第五轮闭合。

SDK链global观察覆盖同一旧JWT的Auth GET/PUT、Node GET/PATCH/本人RPC、PostgREST GET/PATCH及直接RPC；写入仅合成账号的幂等资料标记，不改权限/邮箱/密码。先记录即时状态，再测Node缓存61秒及JWT实际exp+35秒，分别验证原生读写拒绝、有限REST读写/RPC残留和最终拒绝；本轮结果见顶部第五轮与最终报告。

审查收紧：Auth撤销必须401/403并匹配已知会话/JWT错误，429/5xx不算成功；Node PATCH先有global前本人一行/标记写入正控制；REST PATCH必须返回本人一行和标记，并由后续SELECT回读，200空数组不算可写。输出仅状态/错误枚举与核验布尔值。

依据：[固定Auth默认组配置](https://github.com/supabase/auth/blob/v2.189.0/internal/conf/configuration.go)、[admin建用户](https://github.com/supabase/auth/blob/v2.189.0/internal/api/admin.go)、[JWT签发](https://github.com/supabase/auth/blob/v2.189.0/internal/tokens/service.go)、[PostgREST14.12错误映射](https://github.com/PostgREST/postgrest/blob/v14.12/src/PostgREST/Error.hs)。生产有效默认角色仍是上线前只读核查项，不从隔离配置推定。

第三轮实机：Auth直连/TLS健康均200，业务schema加载成功；ready2/0、schema3/0、sdk21/1、native80/1、direct49/0、limits4/0，EXIT1，项目req227auth_f7600565b0e3已清理、既有容器不变。初始化修正已得到实际启动证据。state=/tmp/req227-auth-xbvs2plp，bootstrap目录=/tmp/req227-bootstrap.XnELRL。

剩余SDK失败停在sdk_rls_own_profile_only，尚无状态/行数对照，后续跨账号/RPC/global因此未执行。reauth599请求总耗时1087ms，完成时间不是nonce校验时间，不能单凭跨界推断Auth过期错误。固定UMD实际源码的提前刷新窗口为90秒；新增真实SDK+合成HTTP用例复现，即使autoRefreshToken=false，旧70秒JWT仍会在读操作触发按需刷新。将隔离JWT改为180秒避开不具代表性的持续刷新，生产已知3600秒及OTP600秒不变；是否完整解释SDK失败待对照验证，不改业务绕过断言。

run --retry-failed仅执行ready/schema前置、sdk-security及native-reauth599；复用已通过注册、其他TTL/24h/重发轮换/串行消费、直接入口和限流。真实SDK安全链路需重新造数据，允许重复必要前置。599增加实际PUT开始时刻/安全错误码；SDK增加同一初始JWT的原始REST与SDK状态/行数/本人匹配布尔对照，不打印标识/令牌/正文。180秒JWT的global残留观察约需3—4分钟，仍在每阶段600秒上限内；资源仍848MiB/1.45CPU，不放宽TLS。

已观测：同码并发验码接受2次，串行重复消费被拒绝，沿用接受的原生并发边界。限流阶段403=12、429=28；这证明隔离受控入口触发429，不推导严格每账号次数、生产配额或分布式保证。内部直连以另一个IP头得到403而非429，生产直连绕行/IP信任门禁仍保留。

```text
auth-email-integration/
├── run.py             复用原stack的主机/资源/锁/镜像/清理生命周期
├── profile.py         七服务配置及现有官方Caddy/PostgREST实际image ID核查
├── cleanup.py         登记路径/指纹/镜像引用核对后的最终清理，默认只检查
├── cases/             原生时间/重发、真实SDK/权限、原始入口合同
├── fixtures/          独立库角色/仓库SQL子集、实际Node处理器、隔离TLS反代
└── docs/
    ├── README.md          模块职责、运行边界与历史证据
    ├── runbook.md         预检/运行历史与最终定点清理
    ├── acceptance-results.md 21条Requirement与46个Scenario分层验收
    ├── history-operations.md 历史47账号的运营核验/处置
    └── release-and-smtp.md SMTP预算、生产启用及回滚顺序
```

cases/readiness.cjs单独负责无凭据的固定内部健康探测，只输出状态/固定版本匹配与白名单错误码；common调用它，run在失败清理前只取本轮标签容器的退出/OOM/健康状态，不读取环境、原始日志或State.Error。

第二轮诊断：Auth退出1、oom=false；直连超时/TLS入口502，其他服务运行/健康，项目req227auth_aac2c6234b63已清理、既有容器不变。state=/tmp/req227-auth-1nvphdv3，补丁目录/tmp/req227-diag.kmcZFX。固定Auth的00迁移会CREATE OR REPLACE auth.uid，而旧init提前以postgres创建该函数，造成函数所有权冲突；这是隔离夹具缺陷，不是生产处置。现将兼容函数放到Auth健康/原生迁移完成后的setup.sql，再加载业务基线，保留原生迁移所有权和权限。源级迁移顺序护栏先红后绿（Python当前11项），实机启动及后续合同仍待确认，不声称已读到原始错误或已经通过。

依据：[固定Auth初始化迁移](https://github.com/supabase/auth/blob/v2.189.0/migrations/00_init_auth_schema.up.sql)、[PostgreSQL17函数所有权规则](https://www.postgresql.org/docs/17/sql-createfunction.html)。CREATE OR REPLACE保留已有owner，Auth原生迁移须先于测试兼容函数。profile、资源额度、镜像、网站及生产SQL不变。

2026-12-06实机v1已授权执行，ready仅capture检查通过、Auth就绪失败，退出1；项目req227auth_250e9c721ecf cleanup=completed，既有容器标识/状态相同。state=/tmp/req227-auth-52kfw7eu、解压=/tmp/req227-final.VeEJmq，保留到本轮最终定点清理。尚未加载业务schema或执行sdk/native/direct/limits。根因未知，诊断补丁不变profile/限额、不放宽TLS，授权内重试取得分层证据；不得把本机诊断单测通过写为原生修复成功。

仅新增必要小型源码，不复制依赖、生产数据、.env、镜像或真实凭据。新模块放既有scripts目录，避免重排已有8项的auth-email/fixtures；新目录每层≤8项、每文件≤800行。

## 本轮计划与证据分层

1. 检查并补正尚未执行的原生增量：明确600秒/60秒/24h的边界取样与运行延迟，增加重复消费/轮换/原生限流，保留真实响应。
2. 使用固定官方Auth、Postgres、现有官方PostgREST与Caddy镜像的隔离副本；同一随机JWT配置，Node复用当前server.js真实处理器，SDK使用项目已固定UMD。TLS使用本轮Caddy internal CA，仅把公共根证书交给Node；不关闭证书校验。
3. 隔离DB加载仓库认证相关SQL子集，验证RLS/原始RPC及Node授权；不声称已复制生产完整有效RLS/函数。恢复JWT权限与global后的Auth/Node/REST/RPC残留分别测。
4. 本机真实浏览器另测多标签与移除WebLocks后的降级；该部分沿用合成HTTP，仅说明客户端行为，不冒称真实Auth集成或生产验收。
5. 历史47账号只提供私有人工核验/定点处置流程，不读账号行或擅自写生产。SMTP及生产切换/回滚只准备命令和门禁。

## 预检回传（非运行授权）

操作方2026-12-05T18:15:00Z初始回传：VM-4-5-ubuntu、4CPU、load1=0.12、MemAvailable约1.7GiB、磁盘40GiB，未列出req227容器。该初始样本当时没有运行授权；随后新profile check及明确授权均已取得，首次run在ready失败，当前证据见上文，不再要求重复授权。

七服务同机上限候选：DB256MiB、Auth192、捕获64、Node96、合同128、PostgREST64、Caddy48，共848MiB；swap上限等于各自内存，不增加测试swap。CPU依次0.15/0.75/0.10/0.10/0.15/0.10/0.10，合计1.45核。启动要求至少1664MiB可用内存，运行中最低768MiB。需要再次拉取已清理的Node/Postgres测试镜像时占用用额外磁盘/带宽；现有Auth/REST/Caddy仅复用实际运行image ID，不pull移动tag。共享宿主仍存在CPU/IO/内存竞争，限额及2秒监控不是零影响保证。

只用新随机项目、新DB/状态/CA卷、internal网络；不开放宿主端口，不挂生产卷、网络、socket或配置。MemAvailable<768MiB等原监控阈值触发中止及本轮finally清理；不自动重启/修改既有容器。check不pull、不建资源、不读密钥、不创建互斥文件；run必须操作方在看到完整包后明确授权。

## 执行裁定

- 本轮不安装Docker/WSL、不重做已经完成的准备；本机无运行条件时先完成可执行工具/浏览器验证，容器实际结果等待明确授权与操作回传。
- SDK文档没有2.111.0索引，当前文档只辅助，参数与锁行为以本地固定UMD及实际HTTP为准。PostgREST配置核对v14.12官方文档；Caddy隔离TLS按官方文档，不扩展生产架构。
- 未执行结果保持待验，不以离线护栏/语法检查冒称原生测试通过。

操作入口：[运行与清理](runbook.md)、[历史账号最小处置](history-operations.md)、[SMTP与上线回滚](release-and-smtp.md)、[逐项验收](acceptance-results.md)。

Ruling：没有WebLocks时新增邮箱认证操作明确拒绝，已有密码登录保留——真实Chrome已复现跨标签迟到会话覆盖；代价是旧浏览器必须升级，不实现第二套跨标签锁。

Ruling：白名单本人通知RPC转发已验真用户JWT——仓库基线函数依赖auth.uid，service_role无该subject会返回0；表写仍按原代理鉴权使用服务身份。真实DB贯通结果已由第五轮42项验证，生产等价性仍待。

时间边界采用独立合成账号和受限service_role夹具调整sent_at/session.created_at，不修改Auth逻辑或生成验证码。599秒/24h前1秒记录请求起始延迟（须<800ms）与完成延迟；若调度跨过边界，记为未通过/取样不确定，不能改Auth阈值来迎合测试。600/86400样本实际请求在等号后到达，不声称数学瞬时等号可观测。并发消费如实记录原生接受数量，不承诺单次原子消费。原70秒JWT已因短于固定SDK刷新窗口改为180秒，仍只是隔离加速值，不是生产3600秒配置。

一手依据：[Auth v2.189.0](https://github.com/supabase/auth/tree/v2.189.0)、[PostgREST v14配置](https://docs.postgrest.org/en/v14/references/configuration.html)、[Caddy内部CA](https://caddyserver.com/docs/caddyfile/directives/tls)。SDK以项目UMD及其SHA为准；Caddy适配候选仅执行adapt，不validate/provision/reload生产配置。
